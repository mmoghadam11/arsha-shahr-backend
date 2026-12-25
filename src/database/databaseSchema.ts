import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

// ---------------------------------------------------------
// جدول ادمین‌ها
// ---------------------------------------------------------
export const adminsTable = sqliteTable('admins', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  username: text('username').notNull().unique(),
  // هش رمز عبور (PBKDF2) به‌همراه salt در یک رشته
  passwordHash: text('password_hash').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------
// جدول پروژه‌ها
// ---------------------------------------------------------
export const projectsTable = sqliteTable('projects', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // آدرس خوانا برای URL مثل /projects/borj-afagh
  slug: text('slug').notNull().unique(),
  title: text('title').notNull(),
  // توضیح کوتاه برای کارت لندینگ
  summary: text('summary').notNull(),
  // توضیح کامل برای صفحه‌ی پروژه
  description: text('description').notNull(),
  location: text('location'),
  status: text('status', { enum: ['planned', 'in_progress', 'completed'] })
    .notNull()
    .default('in_progress'),
  // مشخصات اختیاری پروژه
  unitCount: integer('unit_count'),
  areaSquareMeters: integer('area_square_meters'),
  // تاریخ شروع و پایان (میلادی، فرمت YYYY-MM-DD)؛ نمایش به شمسی در فرانت انجام می‌شود
  startDate: text('start_date'),
  endDate: text('end_date'),
  // آدرس کامل فایل index.htm تور مجازی (3DVista) که مستقیم روی صندوقچه بارگذاری شده؛ اختیاری
  virtualTourUrl: text('virtual_tour_url'),
  coverImageKey: text('cover_image_key'),
  // فیلم اختیاری است؛ بعضی پروژه‌ها ندارند
  videoKey: text('video_key'),
  isPublished: integer('is_published', { mode: 'boolean' })
    .notNull()
    .default(true),
  sortOrder: integer('sort_order').notNull().default(0),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
  updatedAt: integer('updated_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------
// جدول تصاویر هر پروژه (گالری)
// ---------------------------------------------------------
export const projectImagesTable = sqliteTable(
  'project_images',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    imageKey: text('image_key').notNull(),
    caption: text('caption'),
    sortOrder: integer('sort_order').notNull().default(0),
  },
  (table) => ({
    projectIndex: index('project_images_project_idx').on(table.projectId),
  }),
);

// ---------------------------------------------------------
// جدول مکالمه‌ها (هر سؤال کاربر یک مکالمه با توکن پیگیری است)
// ---------------------------------------------------------
export const conversationsTable = sqliteTable(
  'conversations',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    projectId: integer('project_id')
      .notNull()
      .references(() => projectsTable.id, { onDelete: 'cascade' }),
    // توکن تصادفی که کاربر با آن مکالمه را پیگیری می‌کند
    // فقط هش آن ذخیره می‌شود تا اگر دیتابیس لو رفت توکن‌ها لو نروند
    trackingTokenHash: text('tracking_token_hash').notNull().unique(),
    // اسم یا راه تماس اختیاری که کاربر می‌دهد
    senderName: text('sender_name'),
    hasUnreadByAdmin: integer('has_unread_by_admin', { mode: 'boolean' })
      .notNull()
      .default(true),
    hasUnreadByUser: integer('has_unread_by_user', { mode: 'boolean' })
      .notNull()
      .default(false),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
    // مبنای حذف خودکار بعد از یک ماه
    lastMessageAt: integer('last_message_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    lastMessageIndex: index('conversations_last_message_idx').on(
      table.lastMessageAt,
    ),
  }),
);

// ---------------------------------------------------------
// جدول پیام‌ها
// ---------------------------------------------------------
export const messagesTable = sqliteTable(
  'messages',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    conversationId: integer('conversation_id')
      .notNull()
      .references(() => conversationsTable.id, { onDelete: 'cascade' }),
    sender: text('sender', { enum: ['user', 'admin'] }).notNull(),
    body: text('body').notNull(),
    createdAt: integer('created_at', { mode: 'timestamp' })
      .notNull()
      .$defaultFn(() => new Date()),
  },
  (table) => ({
    conversationIndex: index('messages_conversation_idx').on(
      table.conversationId,
    ),
  }),
);

// ---------------------------------------------------------
// جدول بازدیدهای روزانه (تجمیعی، بدون ذخیره‌ی IP خام)
// ---------------------------------------------------------
export const dailyVisitsTable = sqliteTable(
  'daily_visits',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    // فرمت YYYY-MM-DD
    visitDate: text('visit_date').notNull(),
    // اگر null باشد یعنی بازدید صفحه‌ی لندینگ، وگرنه بازدید یک پروژه
    projectId: integer('project_id').references(() => projectsTable.id, {
      onDelete: 'cascade',
    }),
    totalViews: integer('total_views').notNull().default(0),
    uniqueVisitors: integer('unique_visitors').notNull().default(0),
  },
  (table) => ({
    dateProjectIndex: index('daily_visits_date_project_idx').on(
      table.visitDate,
      table.projectId,
    ),
  }),
);

// ---------------------------------------------------------
// جدول بازدیدکننده‌های یکتا در هر روز (هش روزانه، برای شمارش یکتا)
// ---------------------------------------------------------
export const dailyVisitorHashesTable = sqliteTable(
  'daily_visitor_hashes',
  {
    id: integer('id').primaryKey({ autoIncrement: true }),
    visitDate: text('visit_date').notNull(),
    projectId: integer('project_id'),
    visitorHash: text('visitor_hash').notNull(),
  },
  (table) => ({
    uniqueIndex: index('daily_visitor_hashes_lookup_idx').on(
      table.visitDate,
      table.projectId,
      table.visitorHash,
    ),
  }),
);

// ---------------------------------------------------------
// جدول لاگ خطاها برای مانیتورینگ
// ---------------------------------------------------------
export const errorLogsTable = sqliteTable('error_logs', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  path: text('path').notNull(),
  method: text('method').notNull(),
  message: text('message').notNull(),
  createdAt: integer('created_at', { mode: 'timestamp' })
    .notNull()
    .$defaultFn(() => new Date()),
});

// ---------------------------------------------------------
// جدول تلاش‌های ناموفق ورود (برای جلوگیری از حدس زدن رمز)
// ---------------------------------------------------------
export const loginAttemptsTable = sqliteTable('login_attempts', {
  id: integer('id').primaryKey({ autoIncrement: true }),
  // هش IP کلاینت؛ IP خام هرگز ذخیره نمی‌شود
  clientHash: text('client_hash').notNull().unique(),
  failedCount: integer('failed_count').notNull().default(0),
  windowStartedAt: integer('window_started_at', { mode: 'timestamp' }).notNull(),
  // اگر پر باشد تا این زمان اجازه‌ی تلاش ندارد
  lockedUntil: integer('locked_until', { mode: 'timestamp' }),
});