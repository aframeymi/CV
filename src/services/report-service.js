// Saving, changing, and deleting reports. The routes decide who may do it; this module only does it.
import prisma from '../../prismaClient.js';
import { deleteImage, saveImage } from './image-storage.js';

export class UnknownNeighborhoodError extends Error {
  constructor() {
    super('Invalid neighborhoodId.');
  }
}

// Creates a report with its first status entry and, if a file was uploaded, its image.
// The image is written only once the neighborhood is known to exist, and removed again if saving fails.
export async function createReport({ title, description, neighborhoodId }, author, uploadedFile) {
  await requireNeighborhood(neighborhoodId);
  const image = uploadedFile ? await saveImage(uploadedFile) : null;
  try {
    return await saveReportWithHistory({ title, description, neighborhoodId, author, image });
  } catch (error) {
    if (image) {
      await removeImageAfterFailure(image);
    }
    throw error;
  }
}

// `changes` holds only the title and description, so no other column can be changed this way
export function updateReportText(reportId, changes) {
  return prisma.report.update({ where: { id: reportId }, data: changes });
}

export function deleteReport(reportId) {
  return prisma.report.delete({ where: { id: reportId } });
}

async function requireNeighborhood(neighborhoodId) {
  const neighborhood = await prisma.neighborhood.findUnique({ where: { id: neighborhoodId } });
  if (!neighborhood) {
    throw new UnknownNeighborhoodError();
  }
}

// Saves the report, its first status entry, and its image attachment together, or none of them
function saveReportWithHistory({ title, description, neighborhoodId, author, image }) {
  return prisma.$transaction(async (tx) => {
    const report = await tx.report.create({
      data: { title, description, imageUrl: image?.url ?? null, status: 'OPEN', authorId: author.id, neighborhoodId },
    });
    await tx.statusChange.create({
      data: { reportId: report.id, from: 'OPEN', to: 'OPEN', changedBy: author.email || null },
    });
    if (image) {
      await tx.attachment.create({
        data: { reportId: report.id, url: image.url, mimeType: image.mimeType, sizeBytes: image.sizeBytes },
      });
    }
    return report;
  });
}

// The report was not saved, so its image must not stay behind. A failure here is logged, not thrown,
// so the original error still reaches the error handler.
async function removeImageAfterFailure(image) {
  await deleteImage(image).catch((cleanupError) => console.error('Could not remove image:', cleanupError.message));
}
