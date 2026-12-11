import { db, transaction } from '../config/db.js';
import { canTransition, ticketScope } from '../domain/tickets.js';
import { TicketResponseDto } from '../dto/tickets.js';
import { Problem } from '../middleware/errors.js';

const person = { select: { id: true, name: true } };
const commentSelect = { id: true, body: true, createdAt: true, author: person };
const historySelect = { id: true, fromStatus: true, toStatus: true, createdAt: true, actor: person };
const missing = () => new Problem(404, 'Обращение не найдено.');
const conflict = message => new Problem(409, message);

async function activeCategory(tx, id) {
  const category = await tx.category.findUnique({ where: { id } });
  if (!category) throw new Problem(404, 'Категория не найдена.');
  if (!category.isActive) throw new Problem(400, 'Выберите активную категорию.');
}

async function visibleTicket(client, user, id, select) {
  const ticket = await client.ticket.findFirst({ where: { id, ...ticketScope(user) }, select });
  if (!ticket) throw missing();
  return ticket;
}

async function readPage(model, where, select, { page, limit }, direction = 'desc') {
  const [items, total] = await Promise.all([
    model.findMany({
      where, select, orderBy: [{ createdAt: direction }, { id: direction }],
      skip: (page - 1) * limit, take: limit
    }),
    model.count({ where })
  ]);
  return { items, page, limit, total };
}

export function createTicket(user, dto) {
  return transaction(async tx => {
    await activeCategory(tx, dto.categoryId);
    const createdAt = new Date();
    return tx.ticket.create({
      data: {
        ...dto, createdAt, requesterId: user.id,
        history: { create: { actorId: user.id, toStatus: 'NEW', createdAt } }
      },
      select: TicketResponseDto
    });
  });
}

export function listTickets(user, { status, ...paging }) {
  return transaction(tx => readPage(tx.ticket, { ...ticketScope(user), status }, TicketResponseDto, paging));
}

export function getTicket(user, id) {
  return visibleTicket(db, user, id, TicketResponseDto);
}

export function editTicket(user, id, dto) {
  return transaction(async tx => {
    const ticket = await visibleTicket(tx, user, id);
    if (ticket.status !== 'NEW') {
      throw conflict('Заголовок, описание и категорию можно изменить только у нового тикета.');
    }
    if (dto.categoryId !== undefined) await activeCategory(tx, dto.categoryId);
    return tx.ticket.update({ where: { id }, data: dto, select: TicketResponseDto });
  });
}

export function changeStatus(user, id, status) {
  return transaction(async tx => {
    const ticket = await visibleTicket(tx, user, id);
    if (!canTransition(ticket, status)) throw conflict('Переход в этот статус недоступен.');
    const now = new Date();
    const changed = await tx.ticket.updateMany({
      where: { id, status: ticket.status, ...ticketScope(user) },
      data: { status, ...(status === 'RESOLVED' ? { resolvedAt: now } : {}) }
    });
    if (!changed.count) throw conflict('Состояние тикета уже изменилось.');
    await tx.statusHistory.create({
      data: { ticketId: id, actorId: user.id, fromStatus: ticket.status, toStatus: status, createdAt: now }
    });
    return tx.ticket.findUniqueOrThrow({ where: { id }, select: TicketResponseDto });
  });
}

export async function removeTicket(id) {
  const deletedAt = new Date();
  const result = await db.ticket.updateMany({ where: { id, deletedAt: null }, data: { deletedAt } });
  if (!result.count) throw missing();
  return { id, deletedAt };
}

export function listComments(user, id, paging) {
  return transaction(async tx => {
    await visibleTicket(tx, user, id, { id: true });
    return readPage(tx.comment, { ticketId: id }, commentSelect, paging, 'asc');
  });
}

export function addComment(user, id, dto) {
  return transaction(async tx => {
    const ticket = await visibleTicket(tx, user, id);
    if (ticket.status === 'RESOLVED') throw conflict('Заявка уже решена.');
    const createdAt = new Date();
    await tx.ticket.update({
      where: { id },
      data: { updatedAt: createdAt }
    });
    return tx.comment.create({
      data: { ...dto, ticketId: id, authorId: user.id, createdAt }, select: commentSelect
    });
  });
}

export function listHistory(user, id, paging) {
  return transaction(async tx => {
    await visibleTicket(tx, user, id, { id: true });
    return readPage(tx.statusHistory, { ticketId: id }, historySelect, paging, 'asc');
  });
}
