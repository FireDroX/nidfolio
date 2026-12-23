import { ConflictException } from '@nestjs/common';

export class LastProjectContentException extends ConflictException {
  constructor() {
    super(
      'These files are all this project has to show. Add a demo link or delete the project.',
    );
  }
}
