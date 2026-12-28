import { ForbiddenException } from '@nestjs/common';

export class ForbiddenOriginException extends ForbiddenException {}
