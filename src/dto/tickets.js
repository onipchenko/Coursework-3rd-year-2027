import { z } from 'zod';
import { statuses } from '../domain/tickets.js';

export const idDto = z.uuid();
const title = z.string().trim().min(5).max(120);
const description = z.string().trim().min(10).max(4000);
const status = z.enum(statuses);

export const CreateTicketDto = z.strictObject({ title, description, categoryId: idDto });
export const PatchTicketDto = z.strictObject({
  title: title.optional(),
  description: description.optional(),
  categoryId: idDto.optional()
}).refine(value => Object.keys(value).length > 0, 'Укажите поля для изменения.');
export const StatusDto = z.strictObject({ status });

const pageParam = (maximum, fallback) =>
  z.string().regex(/^[1-9]\d*$/).transform(Number).pipe(z.number().int().max(maximum)).optional()
    .transform(value => value ?? fallback);
const paging = { page: pageParam(100_000, 1), limit: pageParam(100, 20) };
export const PageDto = z.strictObject(paging);
export const TicketQueryDto = z.strictObject({ ...paging, status: status.optional() });

export const CommentDto = z.strictObject({
  body: z.string().trim().min(1).max(4000)
});

export const TicketResponseDto = {
  id: true, title: true, description: true,
  category: { select: { id: true, name: true } },
  requester: { select: { id: true, name: true } },
  status: true, createdAt: true
};
