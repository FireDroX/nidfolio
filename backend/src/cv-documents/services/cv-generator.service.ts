import { Inject, Injectable, Optional } from '@nestjs/common';
import { extname } from 'node:path';
import { Worker } from 'node:worker_threads';
import { errorReason } from '../../common/error-reason.js';
import { CvGenerationBusyException } from '../../common/exceptions/cv-documents/cv-generation-busy.exception.js';
import { TurnQueue } from '../../common/turn-queue.js';
import type { Origins } from '../../origins/origins.interface.js';
import type { Portfolio } from '../../portfolios/entities/portfolio.entity.js';
import { applyConfig } from '../../rendering/theme/theme.js';
import { parsePortfolioConfig } from '../../rendering/theme/theme.validator.js';
import { TemplateRegistryService } from '../../templates/services/template-registry.service.js';
import type { CvPdf } from '../cv-document.interface.js';
import {
  CV_GENERATION_TIMEOUT_MS,
  MAX_CV_WORKER_HEAP_MB,
  MAX_WAITING_CV_GENERATIONS,
} from '../cv-documents.constants.js';
import type { CvPdfTask } from '../cv-pdf.renderer.js';
import { type CvStyle, DEFAULT_CV_STYLE, toCvStyle } from '../cv-style.js';
import {
  type CvDocumentSource,
  toCvDocument,
} from '../mappers/cv-document.mapper.js';

export interface CvGenerationLimits {
  timeoutMs: number;
  maxHeapMb: number;
}

export type CvRequest = Omit<CvDocumentSource, 'site' | 'today'>;

const DEFAULT_LIMITS: CvGenerationLimits = {
  timeoutMs: CV_GENERATION_TIMEOUT_MS,
  maxHeapMb: MAX_CV_WORKER_HEAP_MB,
};
const EXTENSION = extname(import.meta.url);
const WORKER = new URL(`../cv-pdf.worker${EXTENSION}`, import.meta.url);
const WORKER_FLAGS =
  EXTENSION === '.ts'
    ? [
        '--import',
        new URL('../../common/register-sources.ts', import.meta.url).href,
      ]
    : [];

@Injectable()
export class CvGeneratorService {
  private readonly turns = new TurnQueue(
    MAX_WAITING_CV_GENERATIONS,
    () => new CvGenerationBusyException(),
  );

  constructor(
    @Inject('Origins') private readonly origins: Origins,
    private readonly templates: TemplateRegistryService,
    @Optional()
    @Inject('CvGenerationLimits')
    private readonly limits: CvGenerationLimits = DEFAULT_LIMITS,
  ) {}

  async generate(request: CvRequest, style?: CvStyle): Promise<CvPdf> {
    const styles = style
      ? { style, reference: style }
      : this.stylesOf(request.portfolio);
    const document = toCvDocument({
      ...request,
      site: this.origins.site,
      today: new Date().toISOString().slice(0, 10),
    });
    const result = await this.turns.run(() =>
      this.runWorker({ document, ...styles }),
    );
    const { buffer, byteOffset, byteLength } = result.pdf;
    return { ...result, pdf: Buffer.from(buffer, byteOffset, byteLength) };
  }

  private stylesOf(
    portfolio: Portfolio,
  ): Pick<CvPdfTask, 'style' | 'reference'> {
    const config = parsePortfolioConfig(portfolio.config);
    const { slug } = portfolio.template;
    return {
      style: toCvStyle(
        applyConfig(this.templates.getTheme(slug), config),
        this.templates.getCvTheme(slug),
      ),
      reference: {
        ...DEFAULT_CV_STYLE,
        fonts: { ...DEFAULT_CV_STYLE.fonts, ...config.fonts },
      },
    };
  }

  private async runWorker(task: CvPdfTask): Promise<CvPdf> {
    const worker = new Worker(WORKER, {
      workerData: task,
      env: {},
      execArgv: WORKER_FLAGS,
      stdout: true,
      stderr: true,
      resourceLimits: { maxOldGenerationSizeMb: this.limits.maxHeapMb },
    });
    worker.stdout.resume();
    worker.stderr.resume();
    let timer: NodeJS.Timeout | undefined;
    try {
      return await new Promise<CvPdf>((resolve, reject) => {
        const fail = (reason: string) =>
          reject(new Error(`The CV generator ${reason}`));
        timer = setTimeout(() => fail('took too long'), this.limits.timeoutMs);
        worker.once('message', resolve);
        worker.once('error', (error) => fail(`failed: ${errorReason(error)}`));
        worker.once('exit', () => fail('stopped without an answer'));
      });
    } finally {
      clearTimeout(timer);
      await worker.terminate();
    }
  }
}
