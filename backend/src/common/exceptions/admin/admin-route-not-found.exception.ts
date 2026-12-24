import { NotFoundException } from '@nestjs/common';

export class AdminRouteNotFoundException extends NotFoundException {
  constructor(method: string, url: string) {
    super(`Cannot ${method} ${url}`);
  }
}
