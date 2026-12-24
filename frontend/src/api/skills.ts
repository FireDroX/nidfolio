import { apiRequest } from './client'

export const SKILLS_MAX = 100
export const SKILL_CATEGORY_MAX = 40
export const SKILL_NAME_MAX = 30

export interface Skill {
  id: number
  category: string
  name: string
}

export type SkillInput = Pick<Skill, 'category' | 'name'>

const PATH = '/api/portfolio/skills'

export function listSkills(signal?: AbortSignal): Promise<Skill[]> {
  return apiRequest<Skill[]>(PATH, { signal })
}

export function createSkill(input: SkillInput): Promise<Skill> {
  return apiRequest<Skill>(PATH, { method: 'POST', body: input })
}

export function updateSkill(id: number, patch: Partial<SkillInput>): Promise<Skill> {
  return apiRequest<Skill>(`${PATH}/${id}`, { method: 'PATCH', body: patch })
}

export function removeSkill(id: number): Promise<void> {
  return apiRequest<void>(`${PATH}/${id}`, { method: 'DELETE' })
}

export function reorderSkills(ids: number[]): Promise<Skill[]> {
  return apiRequest<Skill[]>(`${PATH}/order`, { method: 'PUT', body: { skills: ids } })
}
