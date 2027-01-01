import { parentPort, workerData } from 'node:worker_threads';
import { type CvPdfTask, renderCvPdf } from './cv-pdf.renderer.js';

parentPort!.postMessage(await renderCvPdf(workerData as CvPdfTask));
