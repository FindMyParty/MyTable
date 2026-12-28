import { checkRequirements, ensureBackend } from '../../scripts/backend.mjs';

export default async function setup(project) {
  checkRequirements();
  project.provide('backend', await ensureBackend());
}
