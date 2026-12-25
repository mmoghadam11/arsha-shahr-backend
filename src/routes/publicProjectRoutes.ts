import { Hono } from 'hono';
import { and, asc, desc, eq } from 'drizzle-orm';
import type { AppEnvironment } from '../appTypes';
import { createDatabaseClient } from '../database/databaseClient';
import { projectImagesTable, projectsTable } from '../database/databaseSchema';
import {
  serializeProjectDetail,
  serializeProjectSummary,
} from '../projects/projectSerialization';

const publicProjectRoutes = new Hono<AppEnvironment>();

// لیست پروژه‌های منتشرشده برای لندینگ
publicProjectRoutes.get('/', async (context) => {
  const databaseClient = createDatabaseClient(context.env.DATABASE);

  const publishedProjectRows = await databaseClient
    .select()
    .from(projectsTable)
    .where(eq(projectsTable.isPublished, true))
    .orderBy(asc(projectsTable.sortOrder), desc(projectsTable.createdAt));

  return context.json({
    projects: publishedProjectRows.map((projectRow) =>
      serializeProjectSummary(context.env, projectRow),
    ),
  });
});

// جزئیات یک پروژه با slug
publicProjectRoutes.get('/:slug', async (context) => {
  const requestedSlug = context.req.param('slug');
  const databaseClient = createDatabaseClient(context.env.DATABASE);

  const [foundProject] = await databaseClient
    .select()
    .from(projectsTable)
    .where(
      and(eq(projectsTable.slug, requestedSlug), eq(projectsTable.isPublished, true)),
    )
    .limit(1);

  if (!foundProject) {
    return context.json({ message: 'پروژه پیدا نشد.' }, 404);
  }

  const imageRows = await databaseClient
    .select()
    .from(projectImagesTable)
    .where(eq(projectImagesTable.projectId, foundProject.id))
    .orderBy(asc(projectImagesTable.sortOrder), asc(projectImagesTable.id));

  return context.json({
    project: serializeProjectDetail(context.env, foundProject, imageRows),
  });
});

export default publicProjectRoutes;