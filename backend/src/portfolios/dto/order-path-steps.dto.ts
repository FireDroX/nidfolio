import { orderSchema } from './schemas.js';

export class OrderPathStepsDto {
  pathSteps: number[];
}

export const ORDER_PATH_STEPS_SCHEMA = orderSchema('pathSteps');
