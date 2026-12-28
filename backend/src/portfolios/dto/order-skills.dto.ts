import { orderSchema } from './schemas.js';

export class OrderSkillsDto {
  skills: number[];
}

export const ORDER_SKILLS_SCHEMA = orderSchema('skills');
