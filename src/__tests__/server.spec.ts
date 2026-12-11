import { beforeEach, describe, expect, it, jest } from "@jest/globals";
import request from 'supertest';
import type { Logger } from 'pino';
import type { DMPToolDMPType } from '@dmptool/types';
import type { TemplateNarrative } from '@dmptool/utils';

process.env.APPLICATION_NAME = 'test-app';
process.env.DOMAIN_NAME = 'example.com';
process.env.DYNAMODB_TABLE_NAME = 'test-table';
process.env.DYNAMODB_ENDPOINT = 'test-endpoint';
process.env.ENV = 'tst';
process.env.EZID_BASE_URL = 'test-ezid';
process.env.TOKEN_ISSUER = 'http://localhost:4646';
process.env.TOKEN_AUDIENCES = 'my-\\[a-z]+';
process.env.ACCESS_TOKEN_NAME = 'access_token';
process.env.LOG_LEVEL = 'debug';
process.env.RDS_HOST = 'test-rds';
process.env.SSM_ENDPOINT = 'test-ssm';

import type { NextFunction } from "express";
import type { PlanInterface, UserPlanInterface } from "../dataAccess.js";

// Mock all imported modules
jest.mock('dotenv');
jest.mock('../csv');
jest.mock('../html');
jest.mock('../pdf');
jest.mock('../docx');
jest.mock('../txt');
jest.mock('../helper');
jest.mock('@dmptool/utils');
jest.mock('../dataAccess');

const mockRequireAuth = jest.fn((_req: Request, _res: Response, next: NextFunction) => {
  next();
});
jest.unstable_mockModule('../auth.js', () => ({
  requireAuth: mockRequireAuth,
}));

const mockLaunch = jest.fn();
jest.unstable_mockModule("puppeteer", () => ({
  default: {
    launch: mockLaunch,
  },
  launch: mockLaunch,
}));

const mockExpressJWT = jest.fn(() => (req: Request, res: Response, next: NextFunction) => {
  // Simulate a decoded token for testing purposes if needed
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  (req as any).auth = { id: 1, email: 'test@example.com' };
  next();
});
jest.unstable_mockModule('express-jwt', () => ({
  expressjwt: mockExpressJWT,
}));

const mockRenderHTML = jest.fn();
jest.unstable_mockModule('../html.js', () => ({
  renderHTML: mockRenderHTML,
}));
const mockRenderPdf = jest.fn();
jest.unstable_mockModule('../pdf.js', () => ({
  renderPDF: mockRenderPdf,
}));
const mockRenderCSV = jest.fn();
jest.unstable_mockModule('../csv.js', () => ({
  renderCSV: mockRenderCSV,
}));
const mockRenderDOCX = jest.fn();
jest.unstable_mockModule('../docx.js', () => ({
  renderDOCX: mockRenderDOCX,
}));
const mockRenderTXT = jest.fn();
jest.unstable_mockModule('../txt.js', () => ({
  renderTXT: mockRenderTXT,
}));

const mockRenderTemplateHTML = jest.fn();
const mockTemplateTitle = jest.fn();
jest.unstable_mockModule('../templateHtml.js', () => ({
  renderTemplateHTML: mockRenderTemplateHTML,
  templateTitle: mockTemplateTitle,
}));

const mockLoadDMPFromDynamo = jest.fn();
const mockLoadPlan = jest.fn();
const mockLoadPlansForUser = jest.fn();
const mockHandleMissingMaDMP = jest.fn();
const mockHasPermissionToDownloadNarrative = jest.fn();
const mockLoadTemplate = jest.fn();
const mockIsTemplateDownloadable = jest.fn();
jest.unstable_mockModule('../dataAccess.js', () => ({
  loadTemplate: mockLoadTemplate,
  isTemplateDownloadable: mockIsTemplateDownloadable,
  loadMaDMPFromDynamo: mockLoadDMPFromDynamo,
  loadPlan: mockLoadPlan,
  loadPlansForUser: mockLoadPlansForUser,
  handleMissingMaDMP: mockHandleMissingMaDMP,
  hasPermissionToDownloadNarrative: mockHasPermissionToDownloadNarrative,
}));

const mockInitializeLogger = jest.fn(() => mockLogger);
const mockConvertMySQL = jest.fn();
const mockToErrorMessage = jest.fn();
jest.unstable_mockModule('@dmptool/utils', () => ({
  initializeLogger: mockInitializeLogger,
  convertMySQLDateTimeToRFC3339: mockConvertMySQL,
  toErrorMessage: mockToErrorMessage,
  EnvironmentEnum: {
    DEV: "dev",
    STAGE: "stage",
    PROD: "prod"
  },
  LogLevelEnum: {
    DEBUG: "debug",
    INFO: "info",
    WARN: "warn",
    ERROR: "error",
    FATAL: "fatal"
  },
  DMP_LATEST_VERSION: "latest"
}));

const html = await import('../html.js');
const csv = await import('../csv.js');
const pdf = await import('../pdf.js');
const docx = await import('../docx.js');
const txt = await import('../txt.js');
const dataAccess = await import('../dataAccess.js');
const templateHtml = await import('../templateHtml.js');
const app = (await import('../server.js')).default;

const mockLogger = {
  debug: jest.fn(),
  info: jest.fn(),
  warn: jest.fn(),
  error: jest.fn(),
  fatal: jest.fn(),
} as unknown as Logger;

describe('Server', () => {
  let mockPlan: PlanInterface;
  let mockMaDMP: DMPToolDMPType;
  let mockUserDMPs: UserPlanInterface[];

  beforeEach(() => {
    jest.clearAllMocks();

    mockPlan = {
      id: 123,
      dmpId: '11.11111/A1B2C3',
      modified: '2024-01-01 00:00:00',
      visibility: 'private',
    };

    mockMaDMP = {
      dmp: {
        title: 'Test DMP',
        modified: '2024-01-01T00:00:00Z',
        dmp_id: {
          identifier: '11.11111/A1B2C3',
          type: 'doi',
        },
      },
    };

    mockUserDMPs = [
      {
        id: 123,
        dmpId: '11.11111/A1B2C3',
        accessLevel: 'public',
      },
    ];

    // Setup default mocks
    (dataAccess.loadPlan as jest.Mock).mockResolvedValue(mockPlan as never);
    (dataAccess.loadPlansForUser as jest.Mock).mockResolvedValue(mockUserDMPs as never);
    (dataAccess.loadMaDMPFromDynamo as jest.Mock).mockResolvedValue(mockMaDMP as never);
    (dataAccess.hasPermissionToDownloadNarrative as jest.Mock).mockReturnValue(true as never);
    (dataAccess.handleMissingMaDMP as jest.Mock).mockResolvedValue(mockMaDMP as never);
    (html.renderHTML as jest.Mock).mockReturnValue('<html>Test HTML</html>');
    (csv.renderCSV as jest.Mock).mockReturnValue('column1,column2\nvalue1,value2');
    (pdf.renderPDF as jest.Mock).mockResolvedValue(Buffer.from('PDF content') as never);
    (docx.renderDOCX as jest.Mock).mockResolvedValue(Buffer.from('DOCX content') as never);
    (txt.renderTXT as jest.Mock).mockResolvedValue('Plain text content' as never);
  });

  describe('GET /dmps/{*splat}/narrative{.:ext}', () => {
    it('should return HTML narrative with valid token and permissions', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(response.text).toBe('<html>Test HTML</html>');
      expect(html.renderHTML).toHaveBeenCalled();
    });

    it('should return PDF narrative', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'application/pdf')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe('application/pdf');
      expect(pdf.renderPDF).toHaveBeenCalled();
    });

    it('should return CSV narrative', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/csv')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/csv');
      expect(csv.renderCSV).toHaveBeenCalled();
    });

    it('should return DOCX narrative', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(docx.renderDOCX).toHaveBeenCalled();
    });

    it('should return TXT narrative', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/plain')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/plain');
      expect(txt.renderTXT).toHaveBeenCalled();
    });

    it('should return JSON narrative', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'application/json')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('application/json');
      expect(response.body).toEqual(mockMaDMP.dmp);
    });

    describe('PII masking for JSON', () => {
      beforeEach(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (mockMaDMP.dmp as any).contact = {
          name: 'Jane Doe',
          mbox: 'jane.doe@example.org',
          contact_id: [{ identifier: 'jane.doe@example.org', type: 'other' }],
        };
      });

      it('should mask emails when the caller is not logged in', async () => {
        const response = await request(app)
          .get('/dmps/11.11111/A1B2C3/narrative.json');

        expect(response.status).toBe(200);
        expect(response.body.contact.mbox).toBe('j***@example.org');
        expect(response.body.contact.contact_id[0].identifier).toBe('j***@example.org');
        expect(response.body.contact.name).toBe('Jane Doe');
      });

      it('should not mask emails when the caller is logged in', async () => {
        mockRequireAuth.mockImplementationOnce((req: Request, _res: Response, next: NextFunction) => {
          // eslint-disable-next-line @typescript-eslint/no-explicit-any
          (req as any).auth = { id: 1, email: 'test@example.com', jti: 'abc' };
          next();
        });

        const response = await request(app)
          .get('/dmps/11.11111/A1B2C3/narrative.json');

        expect(response.status).toBe(200);
        expect(response.body.contact.mbox).toBe('jane.doe@example.org');
        expect(response.body.contact.contact_id[0].identifier).toBe('jane.doe@example.org');
      });
    });

    it('should default the display options to false when none are specified', async () => {
      await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.html');

      expect(html.renderHTML).toHaveBeenCalledWith(
        {
          includeCoverPage: false,
          includeSectionHeadings: false,
          includeQuestionText: false,
          includeUnansweredQuestions: false,
          includeResearchOutputs: false,
          includeRelatedWorks: false,
          includeCustomizations: false,
        },
        expect.any(Object),
        expect.any(Object),
        mockMaDMP.dmp
      );
    });

    it('should use the display options that were specified', async () => {
      await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.html?includeCoverPage=true&includeQuestionText=true&includeRelatedWorks=false');

      expect(html.renderHTML).toHaveBeenCalledWith(
        expect.objectContaining({ includeCoverPage: true, includeQuestionText: true, includeRelatedWorks: false }),
        expect.any(Object),
        expect.any(Object),
        expect.any(Object)
      );
    });

    describe('includeCustomizations', () => {
      beforeEach(() => {
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        (mockMaDMP.dmp as any).narrative = {
          template: {
            id: 1,
            title: 'Template',
            section: [
              { id: 1, type: 'BASE', order: 1, title: 'Base', question: [{ id: 1, type: 'BASE' }, { id: 2, type: 'CUSTOM' }] },
              { id: 2, type: 'CUSTOM', order: 2, title: 'Custom', question: [{ id: 3, type: 'CUSTOM' }] },
            ],
          },
        };
      });

      it('should leave out the customizations by default', async () => {
        await request(app)
          .get('/dmps/11.11111/A1B2C3/narrative.html');

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rendered = (html.renderHTML as jest.Mock).mock.calls[0][3] as any;
        expect(rendered.narrative.template.section).toEqual([
          { id: 1, type: 'BASE', order: 1, title: 'Base', question: [{ id: 1, type: 'BASE' }] },
        ]);
      });

      it('should leave out the customizations when false', async () => {
        await request(app)
          .get('/dmps/11.11111/A1B2C3/narrative.html?includeCustomizations=false');

        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const rendered = (html.renderHTML as jest.Mock).mock.calls[0][3] as any;
        expect(rendered.narrative.template.section).toHaveLength(1);
      });

      it('should keep the customizations when true', async () => {
        await request(app)
          .get('/dmps/11.11111/A1B2C3/narrative.html?includeCustomizations=true');

        expect(html.renderHTML).toHaveBeenCalledWith(
          expect.any(Object), expect.any(Object), expect.any(Object), mockMaDMP.dmp
        );
      });

      it('should always return the full record as JSON', async () => {
        const response = await request(app)
          .get('/dmps/11.11111/A1B2C3/narrative.json');

        expect(response.body.narrative.template.section).toHaveLength(2);
      });
    });

    it('should detect format from .csv extension', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.csv')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/csv');
      expect(csv.renderCSV).toHaveBeenCalled();
    });

    it('should detect format from .docx extension', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.docx')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe('application/vnd.openxmlformats-officedocument.wordprocessingml.document');
      expect(docx.renderDOCX).toHaveBeenCalled();
    });

    it('should detect format from .json extension', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.json')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('application/json');
    });

    it('should detect format from .pdf extension', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.pdf')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe('application/pdf');
      expect(pdf.renderPDF).toHaveBeenCalled();
    });

    it('should detect format from .txt extension', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.txt')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/plain');
      expect(txt.renderTXT).toHaveBeenCalled();
    });

    it('should default to HTML for unknown extension', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative.xyz')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
      expect(html.renderHTML).toHaveBeenCalled();
    });

    it('should parse multiple Accept header types', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(response.type).toBe('text/html');
    });

    it('should return 404 when user lacks permission', async () => {
      (dataAccess.hasPermissionToDownloadNarrative as jest.Mock).mockReturnValue(false);

      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(404);
      expect(response.text).toBe('DMP not found');
    });

    it('should return 404 when DMP not found in user DMPs', async () => {
      (dataAccess.loadPlan as jest.Mock).mockResolvedValue(undefined as never);

      const response = await request(app)
        .get('/dmps/11.11111/NOTFOUND/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(404);
    });

    it('should return 500 when maDMP cannot be generated', async () => {
      (dataAccess.loadMaDMPFromDynamo as jest.Mock).mockResolvedValue(null as never);
      (dataAccess.handleMissingMaDMP as jest.Mock).mockResolvedValue(null as never);

      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(500);
      expect(response.text).toBe('Unable to generate a narrative at this time');
    });

    it('should return 406 for unsupported format', async () => {
      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'application/unsupported')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(406);
      expect(response.text).toBe('Not Acceptable: Supported formats are HTML, PDF, CSV, DOCX, TXT');
    });

    it('should handle missing maDMP and regenerate', async () => {
      (dataAccess.loadMaDMPFromDynamo as jest.Mock).mockResolvedValue(null as never);
      (dataAccess.handleMissingMaDMP as jest.Mock).mockResolvedValue(mockMaDMP as never);

      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(dataAccess.handleMissingMaDMP).toHaveBeenCalled();
    });

    it('should handle out-of-date maDMP and regenerate', async () => {
      const outdatedMaDMP = {
        ...mockMaDMP,
        dmp: {
          ...mockMaDMP.dmp,
          modified: '2023-01-01T00:00:00Z',
        },
      };
      (dataAccess.loadMaDMPFromDynamo as jest.Mock).mockResolvedValue(outdatedMaDMP as never);
      (dataAccess.handleMissingMaDMP as jest.Mock).mockResolvedValue(mockMaDMP as never);

      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(200);
      expect(dataAccess.handleMissingMaDMP).toHaveBeenCalled();
    });

    it('should return 500 when exception occurs', async () => {
      (dataAccess.loadPlan as jest.Mock).mockRejectedValue(new Error('Database error') as never);

      const response = await request(app)
        .get('/dmps/11.11111/A1B2C3/narrative')
        .set('Accept', 'text/html')
        .set('Cookie', 'dmspt=mock-token');

      expect(response.status).toBe(500);
      expect(response.text).toBe('Document generation failed');
    });
  });

  describe('GET /templates/:versionedTemplateId/narrative{.:ext}', () => {
    let mockTemplate: TemplateNarrative;

    beforeEach(() => {
      mockTemplate = {
        id: 10,
        templateId: 3,
        title: 'NSF: Polar Programs',
        version: 'v2',
        visibility: 'PUBLIC',
        versionType: 'PUBLISHED',
        active: true,
        isDefault: false,
        owner: { uri: 'https://ror.org/021nxhr62', name: 'National Science Foundation' },
        section: [],
      };
      (dataAccess.loadTemplate as jest.Mock).mockResolvedValue(mockTemplate as never);
      (dataAccess.isTemplateDownloadable as jest.Mock).mockReturnValue(true as never);
      (templateHtml.renderTemplateHTML as jest.Mock).mockReturnValue('<html>Template HTML</html>');
      (templateHtml.templateTitle as jest.Mock).mockReturnValue('National Science Foundation: NSF: Polar Programs');
    });

    it('should return a PDF without authentication', async () => {
      const response = await request(app).get('/templates/10/narrative.pdf');

      expect(response.status).toBe(200);
      expect(dataAccess.loadTemplate).toHaveBeenCalledWith(mockLogger, 10, 'dev');
      expect(mockRequireAuth).not.toHaveBeenCalled();
    });

    it('should return a PDF with the old DMP Tool file name', async () => {
      const response = await request(app).get('/templates/10/narrative.pdf');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe('application/pdf');
      expect(response.header['content-disposition']).toBe('inline; filename="NSF_Polar_Programs_v2.pdf"');
      expect(pdf.renderPDF).toHaveBeenCalledWith('<html>Template HTML</html>');
      expect(docx.renderDOCX).not.toHaveBeenCalled();
    });

    it('should return a DOCX', async () => {
      const response = await request(app).get('/templates/10/narrative.docx');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe(
        'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      );
      expect(response.header['content-disposition']).toBe('attachment; filename="NSF_Polar_Programs_v2.docx"');
      expect(docx.renderDOCX).toHaveBeenCalledWith(
        mockLogger,
        'National Science Foundation: NSF: Polar Programs',
        '<html>Template HTML</html>',
        expect.any(Object),
        expect.any(Object)
      );
      expect(pdf.renderPDF).not.toHaveBeenCalled();
    });

    it('should default the margins to millimeters when none are specified', async () => {
      await request(app).get('/templates/10/narrative.docx');

      expect(docx.renderDOCX).toHaveBeenCalledWith(
        expect.anything(),
        expect.any(String),
        expect.any(String),
        { marginTop: 20, marginRight: 25.4, marginBottom: 20, marginLeft: 25.4 },
        expect.any(Object)
      );
    });

    it('should default to a PDF when there is no extension (e.g. a browser link)', async () => {
      const response = await request(app)
        .get('/templates/10/narrative')
        .set('Accept', 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8');

      expect(response.status).toBe(200);
      expect(response.header['content-type']).toBe('application/pdf');
      expect(pdf.renderPDF).toHaveBeenCalled();
    });

    it('should return a DOCX when there is no extension and the Accept header asks for one', async () => {
      const response = await request(app)
        .get('/templates/10/narrative')
        .set('Accept', 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');

      expect(response.status).toBe(200);
      expect(docx.renderDOCX).toHaveBeenCalled();
      expect(pdf.renderPDF).not.toHaveBeenCalled();
    });

    it.each(['html', 'txt', 'json', 'csv', 'foo'])(
      'should return 406 for the .%s extension without loading the template',
      async (ext) => {
        const response = await request(app).get(`/templates/10/narrative.${ext}`);

        expect(response.status).toBe(406);
        expect(response.text).toBe('Not Acceptable: Supported formats are PDF and DOCX');
        expect(dataAccess.loadTemplate).not.toHaveBeenCalled();
        expect(html.renderHTML).not.toHaveBeenCalled();
        expect(txt.renderTXT).not.toHaveBeenCalled();
      }
    );

    it('should return 400 for a non-numeric id', async () => {
      const response = await request(app).get('/templates/abc/narrative.pdf');

      expect(response.status).toBe(400);
      expect(dataAccess.loadTemplate).not.toHaveBeenCalled();
    });

    it('should return 404 when the template does not exist', async () => {
      (dataAccess.loadTemplate as jest.Mock).mockResolvedValue(undefined as never);
      (dataAccess.isTemplateDownloadable as jest.Mock).mockReturnValue(false as never);

      const response = await request(app).get('/templates/10/narrative.pdf');

      expect(response.status).toBe(404);
      expect(pdf.renderPDF).not.toHaveBeenCalled();
    });

    it('should return 404 when the template cannot be downloaded', async () => {
      (dataAccess.isTemplateDownloadable as jest.Mock).mockReturnValue(false as never);

      const response = await request(app).get('/templates/10/narrative.pdf');

      expect(response.status).toBe(404);
      expect(response.text).toBe('Template not found');
      expect(pdf.renderPDF).not.toHaveBeenCalled();
    });

    it('should return 500 when an exception occurs', async () => {
      (dataAccess.loadTemplate as jest.Mock).mockRejectedValue(new Error('Database error') as never);

      const response = await request(app).get('/templates/10/narrative.pdf');

      expect(response.status).toBe(500);
      expect(response.text).toBe('Document generation failed');
    });
  });

  describe('GET /narrative-health', () => {
    it('should return ok for health check', async () => {
      const response = await request(app).get('/narrative-health');

      expect(response.status).toBe(200);
      expect(response.text).toBe('ok');
    });
  });
});
