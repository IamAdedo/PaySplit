import { randomUUID } from 'node:crypto';

import type { FastifyInstance } from 'fastify';

import { state } from '../state';

export async function notificationRoutes(app: FastifyInstance): Promise<void> {
  app.post('/sms/send', async (request, reply) => {
    const body = request.body as { to?: string; message?: string };
    if (!body.to || !body.message) {
      return reply.code(400).send({ status: false, message: 'to and message are required' });
    }
    state.messages.push({
      channel: 'sms',
      to: body.to,
      body: body.message,
      sentAt: new Date().toISOString(),
    });
    if (state.scenario.sms === 'failed') {
      return reply.code(502).send({ status: false, message: 'sms delivery failed' });
    }
    return { status: true, data: { message_id: `sms_${randomUUID()}`, status: 'sent' } };
  });

  app.post('/email/send', async (request, reply) => {
    const body = request.body as {
      to?: string;
      subject?: string;
      html?: string;
      text?: string;
    };
    if (!body.to || !body.subject) {
      return reply.code(400).send({ status: false, message: 'to and subject are required' });
    }
    state.messages.push({
      channel: 'email',
      to: body.to,
      subject: body.subject,
      body: body.text ?? body.html ?? '',
      sentAt: new Date().toISOString(),
    });
    if (state.scenario.email === 'failed') {
      return reply.code(502).send({ status: false, message: 'email delivery failed' });
    }
    return { status: true, data: { message_id: `eml_${randomUUID()}`, status: 'sent' } };
  });
}
