import { NotFoundException } from '@nestjs/common';

export class CvProposalNotFoundException extends NotFoundException {
  constructor() {
    super({
      message: 'This proposal is no longer available, import the CV again',
      code: 'cv_proposal_not_found',
    });
  }
}
