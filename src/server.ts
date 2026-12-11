import * as dotenv from 'dotenv';
import { fileURLToPath } from "node:url";
import type { Logger } from 'pino';
import express, { type Response } from "express";
import type { JWTAccessToken } from "./helper.js";
import cookieParser from "cookie-parser";
import { renderCSV } from "./csv.js";
import { renderHTML } from "./html.js";
import { renderPDF } from "./pdf.js";
import { renderDOCX } from "./docx.js";
import { renderTXT } from "./txt.js";
import { renderTemplateHTML, templateTitle } from "./templateHtml.js";
import {
  safeNumber,
  safeBoolean,
  pointsToFontSize,
  getFontFamily,
  removeCustomizations
} from "./helper.js";
import { type Request } from "express-jwt";
import type { DMPToolDMPType } from "@dmptool/types";
import {
  convertMySQLDateTimeToRFC3339,
  EnvironmentEnum,
  initializeLogger,
  LogLevelEnum,
  type TemplateNarrative,
  toErrorMessage,
} from "@dmptool/utils";
import {
  handleMissingMaDMP,
  hasPermissionToDownloadNarrative,
  isTemplateDownloadable,
  loadMaDMPFromDynamo,
  loadPlan,
  loadPlansForUser,
  loadTemplate,
  type PlanInterface,
  type UserPlanInterface
} from "./dataAccess.js";
import { requireAuth } from "./auth.js";
import { maskPII } from "./mask.js";

dotenv.config();

const CSV_TYPE = "text/csv";
const DOCX_TYPE = "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
const HTML_TYPE = "text/html";
const JSON_TYPE = "application/json";
const TXT_TYPE = "text/plain";
const PDF_TYPE = "application/pdf";

// ---------------- Interfaces for formatting options ----------------
// Page margins in millimeters
export interface MarginInterface {
  marginTop: number;
  marginRight: number;
  marginBottom: number;
  marginLeft: number;
}

export interface FontInterface {
  fontFamily: string;
  fontSize: string;
  lineHeight: number;
}

export interface DisplayOptionsInterface {
  includeCoverPage: boolean;
  includeSectionHeadings: boolean;
  includeQuestionText: boolean;
  includeUnansweredQuestions: boolean;
  includeResearchOutputs: boolean;
  includeRelatedWorks: boolean;
  includeCustomizations: boolean;
}

interface OptionsInterface {
  version: string | null;
  display: DisplayOptionsInterface;
  margin: MarginInterface;
  font: FontInterface;
}

// ---------------- Convert query params into options ----------------
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function prepareOptions(params: any): OptionsInterface {
  return {
    version: params?.version,
    display: {
      includeCoverPage: safeBoolean(params?.includeCoverPage as string, false),
      includeSectionHeadings: safeBoolean(params?.includeSectionHeadings as string, false),
      includeQuestionText: safeBoolean(params?.includeQuestionText as string, false),
      includeUnansweredQuestions: safeBoolean(params?.includeUnansweredQuestions as string, false),
      includeResearchOutputs: safeBoolean(params?.includeResearchOutputs as string, false),
      includeRelatedWorks: safeBoolean(params?.includeRelatedWorks as string, false),
      includeCustomizations: safeBoolean(params?.includeCustomizations as string, false),
    },
    margin: {
      marginTop: safeNumber(params?.marginTop as string, 20),
      marginRight: safeNumber(params?.marginRight as string, 25.4),
      marginBottom: safeNumber(params?.marginBottom as string, 20),
      marginLeft: safeNumber(params?.marginLeft as string, 25.4),
    },
    font: {
      fontFamily: getFontFamily(params?.fontFamily as string),
      fontSize: pointsToFontSize(safeNumber(params?.fontSize as string, 11)),
      lineHeight: safeNumber(params?.lineHeight as string, 120),
    }
  }
}

// ----------------- Process the incoming Accept types  -----------------
function processAccept(accept: string): string[] {
  // The accept header may contain a lot of info and several types
  //   e.g. text/html,application/xhtml+xml,application/xml;q=0.9,*/*;v=b3;q=0.7
  const rawTypes = accept ? accept.split(";")[0] : "";
  return rawTypes.split(",");
}

// ----------------- Determine the requested format  -----------------
// Get the format the user wants the document in from either the specified
// file extension OR the Accept header
function determineAccept(req: Request): string {
  // Handle both string and array cases for req.params.ext
  const extValue = Array.isArray(req.params.ext) ? req.params.ext[0] : req.params.ext;
  if (extValue && extValue.length > 0) {
    switch (extValue.toLowerCase()) {
      case "csv": return CSV_TYPE;
      case "docx": return DOCX_TYPE;
      case "json": return JSON_TYPE;
      case "pdf": return PDF_TYPE;
      case "txt": return TXT_TYPE;
      default: return HTML_TYPE;
    }
  }
  return req.headers["accept"] || HTML_TYPE;
}

// ----------------- Process the environment variables  -----------------
function loadEnvSettings(): { logLevel: LogLevelEnum, env: EnvironmentEnum } {
  const rawLogLevel: string = process.env.LOG_LEVEL ? process.env.LOG_LEVEL.toUpperCase() : 'INFO';
  const rawEnv: string = process.env.ENV ? process.env.ENV.toUpperCase() : 'DEV';
  return {
    logLevel: LogLevelEnum[rawLogLevel as keyof typeof LogLevelEnum] || LogLevelEnum.INFO,
    env: EnvironmentEnum[rawEnv as keyof typeof EnvironmentEnum] || EnvironmentEnum.DEV,
  };
}

// ----------------- Verify required env variables ----------
const requiredEnvVars = [
  "APPLICATION_NAME",
  "DYNAMODB_TABLE_NAME",
  "EZID_BASE_URL",
  "TOKEN_ISSUER",
  "TOKEN_AUDIENCES",
  "ACCESS_TOKEN_NAME",
  "RDS_HOST"
];
requiredEnvVars.forEach(envVar => {
  if (!process.env[envVar]) {
    throw new Error(`Missing required environment variable: ${envVar}`);
  }
})

// ----------------- Initialize the server  -----------------
const app = express();
app.use(express.json({ limit: "5mb" }));
app.use(cookieParser());

// ----------------- Main entrypoint to fetch a DMP narrative  -----------------
// Matches patterns like:
//   /dmps/11.11111/A1B2C3/narrative
//   /dmps/doi.org/11.12345/JHHG5646jhvh/narrative
app.get("/dmps/{*splat}/narrative{.:ext}", requireAuth, async (req: Request, res: Response) => {
  // Process the environment variables
  const { logLevel, env } = loadEnvSettings();
  const domainName = process.env.DOMAIN_NAME || "localhost:3000";
  const applicationName = process.env.APPLICATION_NAME || "My app";
  const ezidBaseURL = process.env.EZID_BASE_URL || 'https://doi.org/';

  // Get the format the user wants the narrative document in from either
  // the specified file extension OR the Accept header
  const accept: string = determineAccept(req);

  // Get the query params or use defaults
  const { version, display, margin, font } = prepareOptions(req.query);
  // Get the JWT if there is one
  const token = req.auth as JWTAccessToken

  // Verify that a DMP Id was specified in the path
  if (!req.params || !req.params.splat) {
    res.status(400).send("Invalid request");
    return;
  }

  // Get the DMP id from the path
  const dmpId = req.params.splat.toString().replace(",", "/");
  const fullDMPId = ezidBaseURL.endsWith('/') ? `${ezidBaseURL}${dmpId}` : `${ezidBaseURL}/${dmpId}`;

  // Initialize the logger
  const requestLogger: Logger = initializeLogger('narrative-generator', logLevel);

  requestLogger.debug(
    {
      jti: token?.jti,
      userId: token?.id,
      dmpId,
      fullDMPId,
      version,
      format: accept,
      display,
      margin,
      font,
      allowedDMPs: token?.dmpIds ?? []
    },
    'Received request for DMP narrative'
  );

  try {
    const plan: PlanInterface | undefined = await loadPlan(requestLogger, fullDMPId, env);
    if (!plan) {
      requestLogger.warn({ dmpId, jti: token?.jti }, "No Plan found");
      // We return 404 here so that we're not signaling which DMP ids are valid
      res.status(404).send("Plan not found");
      return;
    }

    // Fetch all Plans that the current user has access to
    const usersPlans: UserPlanInterface[] = await loadPlansForUser(
      requestLogger,
      token,
      env
    );
    requestLogger.debug(
      { dmpId, planId: plan.id, nbrPlansForUser: usersPlans.length, jti: token?.jti },
      'Retrieved Plan data from RDS'
    );

    // Fetch the latest maDMP record for the Plan from the DynamoDB table
    let maDMP: DMPToolDMPType | undefined = await loadMaDMPFromDynamo(requestLogger, domainName, fullDMPId, version || undefined);
    requestLogger.debug(
      { dmpId, maDMPModified: maDMP?.dmp?.modified, jti: token?.jti },
      'Retrieved maDMP metadata from DynamoDB'
    );

    // Determine if the maDMP was missing or is out of date or missing the narrative.
    // If so, generate the current maDMP and update the DynamoDB record.
    const rdsDate: string | null = convertMySQLDateTimeToRFC3339(plan?.modified);
    if (!maDMP || rdsDate !== maDMP?.dmp?.modified || !maDMP?.dmp?.narrative) {
      const outdated: boolean = maDMP?.dmp?.modified && rdsDate !== maDMP?.dmp?.modified
      maDMP = await handleMissingMaDMP(
        requestLogger,
        env,
        applicationName,
        domainName,
        plan,
        outdated
      )
    }

    // If the maDMP record could not be generated or retrieved, we need to bail out
    if (!maDMP || !maDMP.dmp) {
      requestLogger.warn({ dmpId, jti: token?.jti }, "Unable to generate narrative for DMP");
      res.status(500).send("Unable to generate a narrative at this time");
      return;
    }

    // Determine if the caller has permission to view the DMP's narrative
    const hasPermission = hasPermissionToDownloadNarrative(maDMP, usersPlans, token);
    if (!hasPermission) {
      requestLogger.warn({ dmpId, jti: token?.jti }, "User does not have permission to download narrative");
      // We return 404 here so that we're not signaling which DMP ids are valid
      res.status(404).send("DMP not found");
      return;
    }

    // Leave out the template customizations (CUSTOM sections and questions) unless they were requested.
    // The JSON format always returns the full maDMP record.
    const narrativeDMP = display.includeCustomizations ? maDMP.dmp : removeCustomizations(maDMP.dmp);

    // Determine which format the user requested and render it accordingly.
    const acceptedTypes = processAccept(accept);
    if (acceptedTypes.includes(CSV_TYPE)) {
      const csv = renderCSV(display, narrativeDMP);
      requestLogger.debug({ dmpId, jti: token?.jti }, "Generating CSV");
      res.type("csv").send(csv);
      return;

    } else if (acceptedTypes.includes(DOCX_TYPE)) {
      const html = renderHTML(display, margin, font, narrativeDMP);
      // Render the HTML first. This will be used to generate the DOCX
      const docx = await renderDOCX(
        requestLogger,
        maDMP.dmp?.title || "Data management plan",
        html,
        margin,
        font
      );
      requestLogger.debug({ dmpId, jti: token?.jti }, "Generating DOCX");
      res.setHeader("Content-Type", DOCX_TYPE);
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="${(maDMP.dmp?.title || "document").replace(/\W+/g, "-")}.docx"`
      );
      res.send(docx);
      return;

    } else if (acceptedTypes.includes(HTML_TYPE)) {
      const html = renderHTML(display, margin, font, narrativeDMP);
      requestLogger.debug({ dmpId, jti: token?.jti }, "Generating HTML");
      res.type("html").send(html);
      return;

    } else if (acceptedTypes.includes(JSON_TYPE)) {
      requestLogger.debug({ dmpId, jti: token?.jti, masked: !token }, "Generating JSON");
      // Anonymous callers can only reach a public DMP, and must not see its PII
      res.type("json").send(token ? maDMP.dmp : maskPII(maDMP.dmp));
      return;

    } else if (acceptedTypes.includes(PDF_TYPE)) {
      // Render the HTML which is then used to render the PDF
      const pdf = await renderPDF(
        renderHTML(display, margin, font, narrativeDMP)
      );
      requestLogger.debug({ dmpId, jti: token?.jti }, "Generating PDF");
      res.setHeader("Content-Type", PDF_TYPE);
      res.setHeader(
        "Content-Disposition",
        `inline; filename="${(maDMP.dmp.title || "document").replace(/\W+/g, "-")}.pdf"`
      );
      res.send(pdf);
      return;

    } else if (acceptedTypes.includes(TXT_TYPE)) {
      // Render the HTML first which is then used to render the TXT
      const txt = await renderTXT(
        renderHTML(display, margin, font, narrativeDMP)
      );
      requestLogger.debug({ dmpId, jti: token?.jti }, "Generating TXT");
      res.type("txt").send(txt);
      return;

    } else {
      requestLogger.debug({ dmpId, jti: token?.jti }, `Unsupported format requested: ${accept}`);
      // The format requested is not supported!
      res.status(406)
        .send("Not Acceptable: Supported formats are HTML, PDF, CSV, DOCX, TXT");
    }

    // If it ends up here somehow return a 500
    res.status(500)
      .send("Unable to process your request at this time.");
    return;
  } catch (e) {
    requestLogger.fatal({ dmpId, jti: token?.jti, err: e }, toErrorMessage(e));
    res.status(500)
      .send("Document generation failed");
    return;
  }
});

// ----------------- Entrypoint to fetch a published Template  -----------------
// Used by the Funder Requirements page to download a blank Template (the sections and
// questions without any answers) as a PDF or DOCX. No authentication is required, but
// only the current published version of a public Template can be downloaded.
// Matches patterns like:
//   /templates/123/narrative       (PDF unless the Accept header asks for DOCX)
//   /templates/123/narrative.pdf
//   /templates/123/narrative.docx
const TEMPLATE_FORMATS_MESSAGE = "Not Acceptable: Supported formats are PDF and DOCX";

// Determine whether the caller wants a PDF or DOCX. Returns undefined if they asked
// for any other format.
function determineTemplateFormat(req: Request): string | undefined {
  const extValue = Array.isArray(req.params.ext) ? req.params.ext[0] : req.params.ext;
  if (extValue && extValue.length > 0) {
    switch (extValue.toLowerCase()) {
      case "pdf": return PDF_TYPE;
      case "docx": return DOCX_TYPE;
      default: return undefined;
    }
  }
  // No extension so default to PDF (e.g. a browser link sends "text/html")
  // unless the Accept header specifically asks for a DOCX
  return processAccept(req.headers["accept"] || "").includes(DOCX_TYPE) ? DOCX_TYPE : PDF_TYPE;
}

app.get("/templates/:versionedTemplateId/narrative{.:ext}", async (req: Request, res: Response) => {
  const { logLevel, env } = loadEnvSettings();
  const { margin, font } = prepareOptions(req.query);
  const requestLogger: Logger = initializeLogger('narrative-generator', logLevel);

  const rawId = Array.isArray(req.params.versionedTemplateId)
    ? req.params.versionedTemplateId[0]
    : req.params.versionedTemplateId;
  if (!rawId || !/^\d+$/.test(rawId)) {
    res.status(400).send("Invalid request");
    return;
  }
  const versionedTemplateId = Number(rawId);

  // Reject unsupported formats before going to the database
  const format: string | undefined = determineTemplateFormat(req);
  if (!format) {
    requestLogger.debug({ versionedTemplateId, ext: req.params.ext }, "Unsupported Template format requested");
    res.status(406).send(TEMPLATE_FORMATS_MESSAGE);
    return;
  }

  requestLogger.debug(
    { versionedTemplateId, format, margin, font },
    'Received request for Template narrative'
  );

  try {
    const template: TemplateNarrative | undefined = await loadTemplate(requestLogger, versionedTemplateId, env);
    if (!isTemplateDownloadable(template) || !template) {
      requestLogger.warn({ versionedTemplateId }, "No published Template found");
      // We return 404 here so that we're not signaling which Template ids are valid
      res.status(404).send("Template not found");
      return;
    }

    // Build the download file name from the title and version (e.g. "NSF_Polar_Programs_v2").
    // Versions are stored with a "v" prefix (e.g. "v2"), so strip it to avoid "vv2"
    const baseName = template.title.replace(/[^a-zA-Z\d\s]/g, "").trim().replace(/\s+/g, "_") || "template";
    const version = String(template.version ?? "").replace(/^v/i, "").replace(/[^\w.-]/g, "");
    const fileName = version ? `${baseName}_v${version}` : baseName;
    const html = renderTemplateHTML(margin, font, template);

    if (format === DOCX_TYPE) {
      const docx = await renderDOCX(requestLogger, templateTitle(template), html, margin, font);
      requestLogger.debug({ versionedTemplateId }, "Generating Template DOCX");
      res.setHeader("Content-Type", DOCX_TYPE);
      res.setHeader("Content-Disposition", `attachment; filename="${fileName}.docx"`);
      res.send(docx);
      return;
    }

    const pdf = await renderPDF(html);
    requestLogger.debug({ versionedTemplateId }, "Generating Template PDF");
    res.setHeader("Content-Type", PDF_TYPE);
    res.setHeader("Content-Disposition", `inline; filename="${fileName}.pdf"`);
    res.send(pdf);
  } catch (e) {
    requestLogger.fatal({ versionedTemplateId, err: e }, toErrorMessage(e));
    res.status(500)
      .send("Document generation failed");
  }
});

// ----------------- ALB Healthcheck -----------------
app.get("/narrative-health", (_: Request, res: Response) => res.send("ok"));

// ----------------- Startup the server  -----------------
const startServer = async () => {
  const PORT = process.env.PORT || 4030;
  app.listen(PORT, () => console.log(`${process.env.APPLICATION_NAME} listening on port ${PORT}`));
}

// Graceful shutdown
const shutdown = async () => {
  try {
    process.exit(0);
  } catch (error) {
    console.log('Error shutting down server:', error);
    process.exit(1);
  }
};

if (!process.listeners('SIGINT').includes(shutdown)) {
  process.on('SIGINT', shutdown);
}
if (!process.listeners('SIGTERM').includes(shutdown)) {
  process.on('SIGTERM', shutdown);
}

// only start listening if this file is run directly
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  startServer().catch((error) => {
    console.log('Error starting server:', error)
    process.exit(1);
  });
}

export default app;
