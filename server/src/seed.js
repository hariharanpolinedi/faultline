import { checkoutSystem } from '@faultline/engine';
import { System } from './models/System.js';
import { createSystem } from './services/systems.js';

/** Gives a new database one system to open, so the app never starts empty. */
export async function addExampleSystem() {
  if (await System.exists({})) return;
  await createSystem({ name: 'Checkout example', ...checkoutSystem });
}
