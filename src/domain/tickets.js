export const statuses = ['NEW', 'IN_PROGRESS', 'RESOLVED'];

const transitions = {
  NEW: ['IN_PROGRESS'],
  IN_PROGRESS: ['RESOLVED'],
  RESOLVED: []
};

export function canTransition(ticket, status) {
  return transitions[ticket.status].includes(status);
}

export function ticketScope(user) {
  const active = { deletedAt: null };
  return user.role === 'admin' ? active : { ...active, requesterId: user.id };
}
