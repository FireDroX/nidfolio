import { NotFoundException } from '@nestjs/common';

export class ReportNotFoundException extends NotFoundException {
  constructor() {
    super('Report not found');
  }
}
