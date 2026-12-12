import './patchAsyncErrors';
import path from 'path';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import compression from 'compression';
import cors from 'cors';
import { corsOrigin } from './corsConfig';
import authRoutes from './routes/auth';
import usersRoutes from './routes/users';
import companiesRoutes from './routes/companies';
import projectsRoutes from './routes/projects';
import projectWorksRoutes from './routes/projectWorks';
import timesheetsRoutes from './routes/timesheets';
import chatRoutes from './routes/chat';
import notificationsRoutes from './routes/notifications';
import jobCompletionsRoutes from './routes/jobCompletions';
import variationsRoutes from './routes/variations';
import incidentsRoutes from './routes/incidents';
import onboardingRoutes from './routes/onboarding';
import uploadsRoutes from './routes/uploads';
import documentsRoutes from './routes/documents';
import companyInvitationsRoutes from './routes/company-invitations';
import xeroRoutes from './routes/xero';
import pushRoutes from './routes/push';
import governanceRoutes from './routes/governance';
import placesRoutes from './routes/places';
import trashRoutes from './routes/trash';
import materialListsRoutes from './routes/materialLists';
import vehiclesRoutes from './routes/vehicles';
import plantLogsRoutes from './routes/plantLogs';
import ramsRoutes from './routes/rams';
import ticketsRoutes from './routes/tickets';
import trainingRoutes from './routes/training';
import snagsRoutes from './routes/snags';
import fleetRoutes from './routes/fleet';

export function createApp() {
  const app = express();
  app.use(
    compression({
      threshold: 1024,
      filter: (req, res) => {
        // Engine.IO frames its own polling payloads. Leave that path alone.
        if (req.path.startsWith('/socket.io')) return false;
        return compression.filter(req, res);
      },
    })
  );
  app.use(
    cors({
      origin: corsOrigin(),
      credentials: true,
    })
  );
  app.use(
    express.json({
      limit: '10mb',
      verify: (req, _res, buf) => {
        (req as Request & { rawBody?: Buffer }).rawBody = Buffer.from(buf);
      },
    })
  );

  const uploadsRoot = path.join(process.cwd(), 'uploads');
  app.use('/files', express.static(uploadsRoot));

  app.get('/health', (_req, res) => {
    res.json({ ok: true, service: 'sitesync-api' });
  });

  // Match mobile client paths (baseURL is /api, not /api/auth)
  app.post('/api/password-reset/request', (_req, res) => {
    res.json({ ok: true, message: 'If implemented, an email would be sent.' });
  });
  app.post('/api/password-reset/reset', (_req, res) => {
    res.json({ ok: true, message: 'Password reset not implemented in this template.' });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api/company-invitations', companyInvitationsRoutes);
  app.use('/api/users', usersRoutes);
  app.use('/api/companies', companiesRoutes);
  app.use('/api/projects', projectWorksRoutes);
  app.use('/api/projects', projectsRoutes);
  app.use('/api/timesheets', timesheetsRoutes);
  app.use('/api/chat', chatRoutes);
  app.use('/api/notifications', notificationsRoutes);
  app.use('/api/job-completions', jobCompletionsRoutes);
  app.use('/api/variations', variationsRoutes);
  app.use('/api/incidents', incidentsRoutes);
  app.use('/api/onboarding', onboardingRoutes);
  app.use('/api/uploads', uploadsRoutes);
  app.use('/api/documents', documentsRoutes);
  app.use('/api/xero', xeroRoutes);
  app.use('/api/push', pushRoutes);
  app.use('/api/governance', governanceRoutes);
  app.use('/api/places', placesRoutes);
  app.use('/api/trash', trashRoutes);
  app.use('/api/material-lists', materialListsRoutes);
  app.use('/api/vehicles', vehiclesRoutes);
  app.use('/api/fleet', fleetRoutes);
  app.use('/api/plant-logs', plantLogsRoutes);
  app.use('/api/rams', ramsRoutes);
  app.use('/api/tickets', ticketsRoutes);
  app.use('/api/training', trainingRoutes);
  app.use('/api/snags', snagsRoutes);

  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('Unhandled route error:', err.message);
    res.status(500).json({ error: 'Internal server error' });
  });

  return app;
}
