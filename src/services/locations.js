// The cities and neighborhoods a report can be about
import prisma from '../../prismaClient.js';

export function listCitiesWithNeighborhoods() {
  return prisma.city.findMany({
    include: { neighborhoods: true },
    orderBy: { name: 'asc' },
  });
}
