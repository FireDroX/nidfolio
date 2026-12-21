import { UnauthorizedException } from '@nestjs/common';

export class InvalidSessionException extends UnauthorizedException {}
