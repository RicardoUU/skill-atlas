import { Router } from 'express';
import type { CustomSourceInput } from '../../shared/types.js';
import {
  addCustomSource,
  getAllSources,
  removeCustomSource,
  setSourceEnabled,
} from '../config/store.js';

export const sourcesRouter = Router();

sourcesRouter.get('/', async (_req, res, next) => {
  try {
    const sources = await getAllSources();
    res.json({ sources });
  } catch (err) {
    next(err);
  }
});

sourcesRouter.post('/', async (req, res, next) => {
  try {
    const input = req.body as CustomSourceInput;
    const created = await addCustomSource(input);
    res.status(201).json({ source: created });
  } catch (err) {
    next(err);
  }
});

sourcesRouter.patch('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const enabled = req.body?.enabled;
    if (typeof enabled !== 'boolean') {
      res.status(400).json({ error: 'Boolean "enabled" is required.' });
      return;
    }
    const sources = await setSourceEnabled(id, enabled);
    res.json({ sources });
  } catch (err) {
    next(err);
  }
});

sourcesRouter.delete('/:id', async (req, res, next) => {
  try {
    const { id } = req.params;
    const sources = await removeCustomSource(id);
    res.json({ sources });
  } catch (err) {
    next(err);
  }
});
