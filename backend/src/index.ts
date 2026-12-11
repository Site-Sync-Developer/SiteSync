import 'dotenv/config';
import { createServer } from 'http';

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection (recovered):', reason);
});
process.on('uncaughtException', (err) => {
  console.error('Uncaught exception (recovered):', err.message);
});
import { Server, type Socket } from 'socket.io';
import { createApp } from './app';
import { corsOrigin } from './corsConfig';
import { verifyToken } from './middleware/auth';
import { prisma } from './db';
import { startXeroTokenRefreshJob } from './jobs/xeroTokenRefreshJob';
import { startOnboardingReminderJob } from './jobs/onboardingReminderJob';

const REQUESTED_PORT = Number(process.env.PORT) || 3001;
const AUTO_FALLBACK_ENABLED = (process.env.PORT_AUTO_FALLBACK ?? 'true') !== 'false';
const MAX_PORT_ATTEMPTS = Number(process.env.PORT_MAX_ATTEMPTS ?? 20);

const app = createApp();
const httpServer = createServer(app);

const io = new Server(httpServer, {
  cors: { origin: corsOrigin(), credentials: true },
});

app.set('io', io);

io.use((socket, next) => {
  const token = socket.handshake.auth?.token as string | undefined;
  if (!token) {
    return next(new Error('Authentication required'));
  }
  try {
    const { sub } = verifyToken(token);
    (socket.data as { userId: string }).userId = sub;
    next();
  } catch {
    next(new Error('Invalid token'));
  }
});

async function joinCompanyRooms(socket: Socket, userId: string) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: {
        role: true,
        companyId: true,
        memberships: { select: { companyId: true } },
      },
    });
    if (!user) return;
    const ids = new Set<string>();
    if (user.companyId) ids.add(user.companyId);
    for (const membership of user.memberships) ids.add(membership.companyId);
    if (user.role === 'superadmin') {
      const companies = await prisma.company.findMany({ select: { id: true } });
      for (const company of companies) ids.add(company.id);
    }
    for (const id of ids) socket.join(`company:${id}`);
  } catch (err) {
    console.error('[socket] failed to join company rooms', err);
  }
}

async function joinCompanyIfAllowed(socket: Socket, userId: string, companyId: string) {
  try {
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { role: true, companyId: true },
    });
    if (!user) return;
    if (user.role === 'superadmin' || user.companyId === companyId) {
      socket.join(`company:${companyId}`);
      return;
    }
    const membership = await prisma.companyMembership.findUnique({
      where: { userId_companyId: { userId, companyId } },
      select: { companyId: true },
    });
    if (membership) socket.join(`company:${companyId}`);
  } catch (err) {
    console.error('[socket] join-company failed', err);
  }
}

io.on('connection', (socket) => {
  const userId = (socket.data as { userId: string }).userId;
  socket.join(`user:${userId}`);
  void joinCompanyRooms(socket, userId);

  socket.on('join-company', (companyId: unknown) => {
    if (typeof companyId !== 'string' || !companyId.trim()) return;
    void joinCompanyIfAllowed(socket, userId, companyId.trim());
  });

  socket.on('join-user-room', (uid: string) => {
    if (uid === userId) socket.join(`user:${uid}`);
  });

  socket.on('join-conversation', (conversationId: string) => {
    socket.join(`conversation:${conversationId}`);
  });

  socket.on('leave-conversation', (conversationId: string) => {
    socket.leave(`conversation:${conversationId}`);
  });

  socket.on('typing', (payload: { conversationId: string; userId?: string }) => {
    socket.to(`conversation:${payload.conversationId}`).emit('user-typing', {
      userId,
      conversationId: payload.conversationId,
    });
  });

  socket.on('stop-typing', (payload: { conversationId: string }) => {
    socket.to(`conversation:${payload.conversationId}`).emit('user-stopped-typing', {
      userId,
      conversationId: payload.conversationId,
    });
  });
});

function startServer(port: number, attemptsLeft: number) {
  const onError = (error: NodeJS.ErrnoException) => {
    if (error.code === 'EADDRINUSE' && AUTO_FALLBACK_ENABLED && attemptsLeft > 0) {
      const nextPort = port + 1;
      console.warn(
        `Port ${port} is busy. Retrying on ${nextPort} (${attemptsLeft} attempt${
          attemptsLeft === 1 ? '' : 's'
        } left)...`,
      );
      setTimeout(() => startServer(nextPort, attemptsLeft - 1), 0);
      return;
    }

    console.error(`Failed to start backend on port ${port}:`, error);
    process.exit(1);
  };

  httpServer.once('error', onError);
  httpServer.listen(port, () => {
    httpServer.off('error', onError);
    const address = httpServer.address();
    const activePort = typeof address === 'object' && address ? address.port : port;
    console.log(`API + Socket.io listening on http://localhost:${activePort}`);
    console.log(`Health: http://localhost:${activePort}/health`);
    console.log(
      `Set EXPO_PUBLIC_API_URL=http://localhost:${activePort}/api and EXPO_PUBLIC_SOCKET_URL=http://localhost:${activePort}`,
    );
    startXeroTokenRefreshJob();
    startOnboardingReminderJob(prisma, io);
  });
}

startServer(REQUESTED_PORT, MAX_PORT_ATTEMPTS);
