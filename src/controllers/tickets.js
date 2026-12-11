import * as service from "../services/tickets.js";
import {
  CommentDto,
  CreateTicketDto,
  idDto,
  PageDto,
  PatchTicketDto,
  StatusDto,
  TicketQueryDto,
} from "../dto/tickets.js";
import { parse } from "../middleware/errors.js";

const id = (req) => parse(idDto, req.params.id);

export async function create(req, res) {
  const ticket = await service.createTicket(
    req.user,
    parse(CreateTicketDto, req.body),
  );
  res.location(`/api/v1/tickets/${ticket.id}`).status(201).json(ticket);
}

export async function list(req, res) {
  res.json(
    await service.listTickets(req.user, parse(TicketQueryDto, req.query)),
  );
}

export async function get(req, res) {
  res.json(await service.getTicket(req.user, id(req)));
}

export async function update(req, res) {
  res.json(
    await service.editTicket(
      req.user,
      id(req),
      parse(PatchTicketDto, req.body),
    ),
  );
}

export async function status(req, res) {
  const dto = parse(StatusDto, req.body);
  res.json(await service.changeStatus(req.user, id(req), dto.status));
}

export async function remove(req, res) {
  res.json(await service.removeTicket(id(req)));
}

export async function comments(req, res) {
  res.json(
    await service.listComments(req.user, id(req), parse(PageDto, req.query)),
  );
}

export async function comment(req, res) {
  res
    .status(201)
    .json(
      await service.addComment(req.user, id(req), parse(CommentDto, req.body)),
    );
}

export async function history(req, res) {
  res.json(
    await service.listHistory(req.user, id(req), parse(PageDto, req.query)),
  );
}
