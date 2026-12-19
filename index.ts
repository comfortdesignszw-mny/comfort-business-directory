import {
  db,
  storage,
  ai,
  router,
  json,
  error,
  requireAuth,
  requireRole,
  roles,
} from '@appdeploy/sdk';

type Business = {
  id: string;
  ownerUserId: string;
  name: string;
  category: string;
  description: string;
  city: string;
  area: string;
  address: string;
  phone: string;
  email: string;
  whatsapp: string;
  website: string;
  logoPath: string;
  imagePaths: string[];
  products?: ProductService[];
  status: 'pending' | 'published' | 'rejected' | 'draft';
  verified: boolean;
  createdAt: string;
  updatedAt: string;
  reviewedAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
};

type ProductService = {
  id: string;
  name: string;
  description: string;
  price: string;
  priceUnit: string;
  imagePath: string;
  ctaAction: 'whatsapp' | 'call' | 'email' | 'website';
  ctaUrl?: string;
  createdAt: string;
};

type Promotion = {
  id: string;
  ownerUserId: string;
  businessId: string;
  businessName: string;
  productName: string;
  description: string;
  price: string;
  ctaLabel: string;
  ctaUrl: string;
  imagePath: string;
  status: 'pending' | 'published' | 'rejected' | 'expired';
  submittedAt: string;
  publishedAt?: string;
  expiresAt?: string;
  reviewedBy?: string;
  rejectionReason?: string;
  impressions?: number;
  clicks?: number;
};

const table = 'businesses';
const promotionsTable = 'promotions';

function cleanText(value: unknown, max = 500): string {
  return typeof value === 'string' ? value.trim().slice(0, max) : '';
}

function isBusinessOwner(business: Business | null, userId: string): boolean {
  return Boolean(business && business.ownerUserId === userId);
}

async function getBusiness(id: string): Promise<Business | null> {
  const [business] = await db.get<Business>(table, [id]);
  return business;
}

function publicFields(b: Business) {
  return {
    id: b.id,
    name: b.name,
    category: b.category,
    description: b.description,
    city: b.city,
    area: b.area,
    logoPath: b.logoPath || '',
    imagePaths: b.imagePaths || [],
    products: (b.products || []).map(({ imagePath, ...product }) => ({ ...product, imagePath })),
    verified: Boolean(b.verified),
    status: b.status,
    createdAt: b.createdAt,
  };
}

async function withMedia<T extends { logoPath?: string; imagePaths?: string[]; products?: ProductService[] }>(item: T) {
  const paths = [item.logoPath, ...(item.imagePaths || []), ...(item.products || []).map((product) => product.imagePath)].filter(Boolean) as string[];
  if (!paths.length) return { ...item, logoUrl: '', imageUrls: [] as string[], products: (item.products || []).map((product) => ({ ...product, imageUrl: '' })) };
  const signed = await storage.url(paths);
  const urlByPath = new Map(signed.map((entry) => [entry.path, entry.url]));
  return {
    ...item,
    logoUrl: item.logoPath ? urlByPath.get(item.logoPath) || '' : '',
    imageUrls: (item.imagePaths || []).map((path) => urlByPath.get(path) || '').filter(Boolean),
    products: (item.products || []).map((product) => ({ ...product, imageUrl: urlByPath.get(product.imagePath) || '' })),
  };
}

async function redirectTo(url: string) {
  return {
    statusCode: 302,
    headers: {
      Location: url,
      'Cache-Control': 'no-store, max-age=0',
      'Referrer-Policy': 'no-referrer',
    },
    body: '',
  };
}

export async function expirePromotionsHandler(event: { type: 'cron'; name: string; scheduledTime: string }) {
  const page = await db.list<Promotion>(promotionsTable, { limit: 100 });
  const now = Date.now();
  const expired = page.items.filter((ad) => ad.status === 'published' && ad.expiresAt && new Date(ad.expiresAt).getTime() <= now);
  for (const ad of expired) {
    await db.tx.update(promotionsTable, [{ id: ad.id, record: { status: 'expired' } }], { patch: true });
  }
  return { statusCode: 200 };
}

export const handler = router({
  'GET /api/_healthcheck': [async () => json({ message: 'Success' })],

  'POST /api/ai/listing-description': [
    requireAuth(),
    async (ctx) => {
      const body = ctx.body as Record<string, unknown>;
      const name = cleanText(body.name, 120);
      const category = cleanText(body.category, 80);
      const city = cleanText(body.city, 80);
      const area = cleanText(body.area, 100);
      const notes = cleanText(body.notes, 900);
      if (!name || !category || !city || !notes || notes.length < 12) {
        return error('Provide the business name, category, city and a few useful notes.', 400);
      }
      try {
        const result = await ai.generate({
          system: 'You are a careful business copywriter for a Zimbabwean business directory. Write accurate, professional, approachable business descriptions. Never invent awards, years of experience, certifications, prices, guarantees, locations, stock or services. Use only supplied facts. Do not add contact details. Keep the description between 70 and 120 words, in natural English, and return only the description.',
          prompt: 'Write a professional business directory description using these details. Business: ' + name + '. Category: ' + category + '. City: ' + city + '. Area: ' + area + '. Owner notes: ' + notes,
          maxTokens: 220,
          thinkingMode: 'FAST',
        });
        const description = cleanText(result.text, 1200);
        if (description.length < 30) return error('The description could not be generated. Please add more detail and try again.', 502);
        return json({ description });
      } catch {
        return error('The AI writing service is temporarily unavailable. Please try again.', 503);
      }
    },
  ],

  'POST /api/ai/discover': [
    async (ctx) => {
      const body = ctx.body as { query?: string };
      const query = cleanText(body.query, 500);
      if (query.length < 4) return error('Describe what kind of business or service you need.', 400);
      try {
        const page = await db.list<Business>(table, { limit: 100 });
        const published = page.items.filter((item) => item.status === 'published');
        if (!published.length) return json({ items: [], summary: 'No published businesses are listed yet. Try again later.' });
        const candidates = published.map((item) => ({
          id: item.id,
          name: item.name,
          category: item.category,
          description: item.description,
          city: item.city,
          area: item.area,
        }));
        const result = await ai.generate({
          system: 'You are a business directory search assistant for Zimbabwe. Match the visitor request only against the supplied published business records. Prioritize explicit city, service, category and relevant description matches. Never invent businesses, services, prices or availability. If a request mentions affordable or cheap but listings contain no price evidence, do not claim a business is affordable; mention that pricing must be confirmed directly. Return only IDs from the supplied records, ordered by relevance, with a concise honest summary.',
          prompt: 'Visitor request: ' + query + '\nPublished businesses: ' + JSON.stringify(candidates) + '\nReturn the best matching business IDs in relevance order. If none match, return an empty list.',
          schema: {
            type: 'object',
            properties: {
              rankedIds: { type: 'array', items: { type: 'string' } },
              summary: { type: 'string' },
            },
            required: ['rankedIds', 'summary'],
            additionalProperties: false,
          },
          maxTokens: 500,
          thinkingMode: 'FAST',
        });
        let parsed: { rankedIds?: string[]; summary?: string } = {};
        try { parsed = JSON.parse(result.text); } catch { return error('AI discovery returned an unreadable result. Please try a simpler search.', 502); }
        const allowed = new Set(published.map((item) => item.id));
        const ids = Array.isArray(parsed.rankedIds) ? parsed.rankedIds.filter((id) => allowed.has(id)).slice(0, 30) : [];
        const ordered = ids.map((id) => published.find((item) => item.id === id)!).filter(Boolean);
        const items = await Promise.all(ordered.map((item) => withMedia(publicFields(item))));
        return json({ items, summary: cleanText(parsed.summary, 260) || 'Results ranked against your request.' });
      } catch {
        return error('AI discovery is temporarily unavailable. Please use the regular directory filters.', 503);
      }
    },
  ],

  'GET /api/promotions': [
    async () => {
      const page = await db.list<Promotion>(promotionsTable, { limit: 100 });
      const now = Date.now();
      const active = page.items.filter((ad) => ad.status === 'published' && ad.expiresAt && new Date(ad.expiresAt).getTime() > now);
      const paths = active.map((ad) => ad.imagePath).filter(Boolean);
      const signed = paths.length ? await storage.url(paths) : [];
      const urlByPath = new Map(signed.map((entry) => [entry.path, entry.url]));
      for (const ad of active) await db.tx.update(promotionsTable, [{ id: ad.id, record: { impressions: (ad.impressions || 0) + 1 } }], { patch: true });
      return json({ items: active.map((ad) => ({ ...ad, imageUrl: urlByPath.get(ad.imagePath) || '' })) });
    },
  ],

  'GET /api/promotions/:id/click': [
    async (ctx) => {
      const [ad] = await db.get<Promotion>(promotionsTable, [ctx.params.id]);
      if (!ad || ad.status !== 'published' || !ad.expiresAt || new Date(ad.expiresAt).getTime() <= Date.now()) return error('This promotion is no longer available.', 404);
      await db.tx.update(promotionsTable, [{ id: ad.id, record: { clicks: (ad.clicks || 0) + 1 } }], { patch: true });
      return redirectTo(ad.ctaUrl);
    },
  ],

  'POST /api/ai/product-copy': [
    requireAuth(),
    async (ctx) => {
      const body = ctx.body as Record<string, unknown>;
      const businessId = cleanText(body.businessId, 100);
      const business = businessId ? await getBusiness(businessId) : null;
      if (!isBusinessOwner(business, ctx.user!.userId) || business!.status !== 'published') return error('An approved business listing is required.', 403);
      const name = cleanText(body.name, 100);
      const notes = cleanText(body.notes, 700);
      const price = cleanText(body.price, 100);
      const imageData = cleanText(body.imageBase64, 4_500_000);
      const mimeType = cleanText(body.imageContentType, 80);
      if (!name || notes.length < 5 || !imageData || !['image/jpeg', 'image/png', 'image/webp'].includes(mimeType)) return error('Upload a product photo and provide a name and a few notes.', 400);
      try {
        const result = await ai.generate({
          system: 'You are a careful product copywriter for a Zimbabwean business directory. Inspect the supplied product photo and use only visible, supportable details and owner notes. Never guess a brand, model, specifications, condition, stock, warranty, certification, price or performance claim. If the photo is ambiguous, say so in the copy. Write a clear product/service description and a shorter persuasive promotional caption. Do not add unsupported claims or contact details.',
          prompt: 'Product/service name: ' + name + '. Owner notes: ' + notes + '. Price information: ' + price + '. Return a product description of 35-65 words and promotional copy of 15-30 words. Both must be accurate and editable.',
          images: [{ data: imageData, mimeType }],
          schema: { type: 'object', properties: { description: { type: 'string' }, promotionalCopy: { type: 'string' } }, required: ['description', 'promotionalCopy'], additionalProperties: false },
          maxTokens: 300, thinkingMode: 'FAST',
        });
        const parsed = JSON.parse(result.text) as { description?: string; promotionalCopy?: string };
        if (!parsed.description || !parsed.promotionalCopy) return error('The AI could not produce both descriptions. Please try again.', 502);
        return json({ description: cleanText(parsed.description, 500), promotionalCopy: cleanText(parsed.promotionalCopy, 260) });
      } catch { return error('The AI product writer is temporarily unavailable. Please try again.', 503); }
    },
  ],

  'GET /api/admin/promotion-performance': [
    requireAuth(),
    requireRole('admin'),
    async () => {
      const page = await db.list<Promotion>(promotionsTable, { limit: 100 });
      const ads = page.items;
      const summary = { total: ads.length, published: ads.filter((a) => a.status === 'published' && a.expiresAt && new Date(a.expiresAt).getTime() > Date.now()).length, impressions: ads.reduce((n, a) => n + (a.impressions || 0), 0), clicks: ads.reduce((n, a) => n + (a.clicks || 0), 0) };
      const campaigns = ads.map((ad) => ({ id: ad.id, productName: ad.productName, businessName: ad.businessName, status: ad.status, price: ad.price, description: ad.description, impressions: ad.impressions || 0, clicks: ad.clicks || 0, ctr: (ad.impressions || 0) ? Number(((ad.clicks || 0) / (ad.impressions || 0) * 100).toFixed(1)) : 0 }));
      let recommendations = 'Collect more campaign activity to generate useful recommendations.';
      if (ads.length) {
        try {
          const result = await ai.generate({ system: 'You are a practical advertising analyst for small businesses in Zimbabwe. Analyse only the supplied campaign data. Clearly distinguish observed metrics from hypotheses. Do not invent conversions, sales, revenue or customer demographics. Give concise actionable recommendations on copy, offer clarity, pricing presentation and CTA. Mention small samples and zero data honestly.', prompt: 'Campaign performance data: ' + JSON.stringify({ summary, campaigns }) + '. Give 3-5 practical recommendations and explain what to test next.', maxTokens: 450, thinkingMode: 'FAST' });
          recommendations = cleanText(result.text, 1800) || recommendations;
        } catch { recommendations = 'Performance metrics are available, but AI recommendations are temporarily unavailable. Try again later.'; }
      }
      return json({ summary, campaigns, recommendations });
    },
  ],

  'POST /api/businesses/:id/products': [
    requireAuth(),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!isBusinessOwner(business, ctx.user!.userId)) return error('Business not found or access denied', 404);
      if (business!.status !== 'published') return error('Your business must be approved before adding products or services.', 403);
      const products = business!.products || [];
      if (products.length >= 5) return error('You can publish a maximum of five products or services per business.', 409);
      const body = ctx.body as Record<string, unknown>;
      const name = cleanText(body.name, 100);
      const description = cleanText(body.description, 320);
      const price = cleanText(body.price, 100);
      const priceUnit = cleanText(body.priceUnit, 40);
      const base64 = cleanText(body.imageBase64, 4_500_000);
      const contentType = cleanText(body.imageContentType, 80);
      const ctaAction = ['whatsapp', 'call', 'email', 'website'].includes(String(body.ctaAction)) ? body.ctaAction as ProductService['ctaAction'] : 'whatsapp';
      const ctaUrl = cleanText(body.ctaUrl, 400);
      if (!name || !description || !price || !priceUnit || !base64 || !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
        return error('Provide a name, image, short description, price and price unit.', 400);
      }
      if (ctaAction === 'website' && !/^https?:\/\//i.test(ctaUrl)) return error('Enter a valid https:// or http:// contact link.', 400);
      const imagePath = 'business-media/' + business!.id + '/products/' + crypto.randomUUID() + (contentType === 'image/png' ? '.png' : contentType === 'image/webp' ? '.webp' : '.jpg');
      const [saved] = await storage.write([{ path: imagePath, content: base64, contentType }]);
      if (!saved) return error('Product image upload failed.', 500);
      const product: ProductService = { id: crypto.randomUUID(), name, description, price, priceUnit, imagePath, ctaAction, ctaUrl, createdAt: new Date().toISOString() };
      const [updated] = await db.tx.update(table, [{ id: business!.id, record: { products: [...products, product], updatedAt: new Date().toISOString() } }], { patch: true });
      if (!updated) return error('Could not save the product or service.', 500);
      const [{ url }] = await storage.url([imagePath]);
      return json({ item: { ...product, imageUrl: url }, count: products.length + 1 }, 201);
    },
  ],

  'DELETE /api/businesses/:id/products/:productId': [
    requireAuth(),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!isBusinessOwner(business, ctx.user!.userId)) return error('Business not found or access denied', 404);
      const products = business!.products || [];
      const product = products.find((entry) => entry.id === ctx.params.productId);
      if (!product) return error('Product or service not found.', 404);
      const next = products.filter((entry) => entry.id !== ctx.params.productId);
      const [updated] = await db.tx.update(table, [{ id: business!.id, record: { products: next, updatedAt: new Date().toISOString() } }], { patch: true });
      if (!updated) return error('Could not remove the product or service.', 500);
      await storage.delete([product.imagePath]);
      return json({ ok: true, count: next.length });
    },
  ],

  'GET /api/admin/promotions': [
    requireAuth(),
    requireRole('admin'),
    async () => {
      const page = await db.list<Promotion>(promotionsTable, { limit: 100 });
      const paths = page.items.map((ad) => ad.imagePath).filter(Boolean);
      const signed = paths.length ? await storage.url(paths) : [];
      const urlByPath = new Map(signed.map((entry) => [entry.path, entry.url]));
      return json({ items: page.items.map((ad) => ({ ...ad, imageUrl: urlByPath.get(ad.imagePath) || '' })) });
    },
  ],

  'POST /api/promotions': [
    requireAuth(),
    async (ctx) => {
      const body = ctx.body as Record<string, unknown>;
      const role = await roles.get();
      const isAdmin = role?.role === 'admin' || role?.role === 'owner';
      const businessId = cleanText(body.businessId, 100);
      const business = businessId ? await getBusiness(businessId) : null;
      if (!business || business.status !== 'published') return error('Choose an approved and published business for this promotion.', 400);
      if (!isAdmin && business.ownerUserId !== ctx.user!.userId) return error('You can only promote your own approved business.', 403);
      const page = await db.list<Promotion>(promotionsTable, { limit: 100 });
      const last = page.items.filter((ad) => ad.ownerUserId === ctx.user!.userId).sort((a, b) => b.submittedAt.localeCompare(a.submittedAt))[0];
      if (last && Date.now() - new Date(last.submittedAt).getTime() < 7 * 86400000) {
        const nextDate = new Date(new Date(last.submittedAt).getTime() + 7 * 86400000).toLocaleString('en-ZW');
        return error('You can submit one promotional ad every seven days. You can submit again after ' + nextDate + '.', 429);
      }
      const productName = cleanText(body.productName, 100);
      const description = cleanText(body.description, 320);
      const price = cleanText(body.price, 100);
      const ctaLabel = cleanText(body.ctaLabel, 32) || 'Contact business';
      const ctaUrl = cleanText(body.ctaUrl, 400);
      const base64 = cleanText(body.imageBase64, 4_500_000);
      const contentType = cleanText(body.imageContentType, 80);
      if (!productName || !description || !price || !/^https?:\/\//i.test(ctaUrl) || !base64 || !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
        return error('Provide a product or service name, photo, short description, price and valid CTA link.', 400);
      }
      const imagePath = 'promotions/' + crypto.randomUUID() + (contentType === 'image/png' ? '.png' : contentType === 'image/webp' ? '.webp' : '.jpg');
      const [saved] = await storage.write([{ path: imagePath, content: base64, contentType }]);
      if (!saved) return error('Promotional image upload failed.', 500);
      const ad: Promotion = {
        id: crypto.randomUUID(), ownerUserId: ctx.user!.userId, businessId: business.id, businessName: business.name,
        productName, description, price, ctaLabel, ctaUrl, imagePath, status: 'pending', submittedAt: new Date().toISOString(), impressions: 0, clicks: 0,
      };
      const [created] = await db.tx.add(promotionsTable, [ad]);
      if (!created) return error('Could not submit your promotion.', 500);
      return json({ item: { ...ad, imagePath: undefined }, message: 'Your promotion is awaiting administrator approval.' }, 201);
    },
  ],

  'POST /api/admin/promotions/:id/review': [
    requireAuth(),
    requireRole('admin'),
    async (ctx) => {
      const [ad] = await db.get<Promotion>(promotionsTable, [ctx.params.id]);
      if (!ad) return error('Promotion not found.', 404);
      const body = ctx.body as { decision?: string; reason?: string };
      if (!['approve', 'reject'].includes(body.decision || '')) return error('Choose approve or reject.', 400);
      const now = new Date();
      const patch = body.decision === 'approve'
        ? { status: 'published', publishedAt: now.toISOString(), expiresAt: new Date(now.getTime() + 48 * 3600000).toISOString(), reviewedBy: ctx.user!.userId }
        : { status: 'rejected', reviewedBy: ctx.user!.userId, rejectionReason: cleanText(body.reason, 300) };
      const [updated] = await db.tx.update(promotionsTable, [{ id: ad.id, record: patch }], { patch: true });
      return updated ? json({ ok: true, status: patch.status }) : error('Promotion review failed.', 500);
    },
  ],

  'GET /api/directory': [
    async (ctx) => {
      const limit = Math.min(Math.max(Number(ctx.query.limit || 60), 1), 100);
      const page = await db.list<Business>(table, {
        limit,
        nextToken: ctx.query.nextToken,
      });
      const approved = page.items
        .filter((item) => item.status === 'published')
        .map(publicFields);
      const items = await Promise.all(approved.map(withMedia));
      return json({ items, nextToken: page.nextToken || null });
    },
  ],

  'GET /api/businesses/:id': [
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!business || business.status !== 'published') return error('Business not found', 404);
      return json(await withMedia(publicFields(business)));
    },
  ],

  'GET /api/businesses/:id/contact/:action': [
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!business || business.status !== 'published') return error('Business not found', 404);
      const action = ctx.params.action;
      if (action === 'call' && business.phone) {
        return redirectTo('tel:' + business.phone.replace(/[^+0-9*#]/g, ''));
      }
      if (action === 'email' && business.email) {
        return redirectTo('mailto:' + encodeURIComponent(business.email));
      }
      if (action === 'whatsapp' && business.whatsapp) {
        return redirectTo('https://wa.me/' + business.whatsapp.replace(/[^0-9]/g, ''));
      }
      if (action === 'locate' && business.address) {
        return redirectTo('https://www.google.com/maps/search/?api=1&query=' + encodeURIComponent(business.address));
      }
      return error('This contact option is not available', 404);
    },
  ],

  'GET /api/account': [
    requireAuth(),
    async (ctx) => {
      const assignment = await roles.get();
      return json({
        user: {
          userId: ctx.user!.userId,
          name: ctx.user!.name || '',
          email: ctx.user!.email || '',
        },
        role: assignment?.role || null,
      });
    },
  ],

  'GET /api/my/businesses': [
    requireAuth(),
    async (ctx) => {
      const page = await db.list<Business>(table, { limit: 100 });
      const owned = page.items.filter((item) => item.ownerUserId === ctx.user!.userId);
      const items = await Promise.all(owned.map(withMedia));
      return json({ items, nextToken: page.nextToken || null });
    },
  ],

  'POST /api/businesses': [
    requireAuth(),
    async (ctx) => {
      const body = ctx.body as Record<string, unknown>;
      const name = cleanText(body.name, 120);
      const description = cleanText(body.description, 1200);
      const city = cleanText(body.city, 80);
      const area = cleanText(body.area, 100);
      const category = cleanText(body.category, 80) === 'Other'
        ? cleanText(body.customCategory, 80)
        : cleanText(body.category, 80);
      if (!name || !description || !city || !area || !category) {
        return error('Complete the required business fields, including a specified category when Other is selected', 400);
      }

      let logoPath = '';
      const logoBase64 = cleanText(body.logoBase64, 4_500_000);
      const logoContentType = cleanText(body.logoContentType, 80);
      if (logoBase64) {
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(logoContentType)) {
          return error('Upload a PNG, JPEG or WebP business logo', 400);
        }
        const path = 'business-media/' + crypto.randomUUID() +
          (logoContentType === 'image/png' ? '.png' : logoContentType === 'image/webp' ? '.webp' : '.jpg');
        const [saved] = await storage.write([{ path, content: logoBase64, contentType: logoContentType }]);
        if (!saved) return error('Business logo upload failed', 500);
        logoPath = path;
      }

      const now = new Date().toISOString();
      const business: Business = {
        id: crypto.randomUUID(),
        ownerUserId: ctx.user!.userId,
        name,
        category,
        description,
        city,
        area,
        address: cleanText(body.address, 240),
        phone: cleanText(body.phone, 60),
        email: cleanText(body.email, 160),
        whatsapp: cleanText(body.whatsapp, 60),
        website: cleanText(body.website, 240),
        logoPath,
        imagePaths: [],
        status: 'pending',
        verified: false,
        createdAt: now,
        updatedAt: now,
      };
      const [created] = await db.tx.add(table, [business]);
      if (!created) return error('Could not create the business listing', 500);
      return json({ item: { ...business, ownerUserId: undefined } }, 201);
    },
  ],

  'PUT /api/businesses/:id': [
    requireAuth(),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!isBusinessOwner(business, ctx.user!.userId)) return error('Business not found or access denied', 404);
      const body = ctx.body as Record<string, unknown>;
      const category = cleanText(body.category, 80) === 'Other'
        ? cleanText(body.customCategory, 80)
        : cleanText(body.category, 80);
      const patch = {
        name: cleanText(body.name, 120),
        category,
        description: cleanText(body.description, 1200),
        city: cleanText(body.city, 80),
        area: cleanText(body.area, 100),
        address: cleanText(body.address, 240),
        phone: cleanText(body.phone, 60),
        email: cleanText(body.email, 160),
        whatsapp: cleanText(body.whatsapp, 60),
        website: cleanText(body.website, 240),
        status: business!.status === 'published' ? 'pending' : business!.status,
        updatedAt: new Date().toISOString(),
      };
      if (!patch.name || !patch.category || !patch.description || !patch.city || !patch.area) {
        return error('Complete the required business fields, including a specified category when Other is selected', 400);
      }
      const [updated] = await db.tx.update(table, [{
        id: business!.id,
        record: patch,
      }], { patch: true });
      if (!updated) return error('Business update failed', 500);
      return json({ ok: true, status: patch.status });
    },
  ],

  'POST /api/businesses/:id/media': [
    requireAuth(),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!isBusinessOwner(business, ctx.user!.userId)) return error('Business not found or access denied', 404);
      const body = ctx.body as { base64?: string; contentType?: string; kind?: string };
      const base64 = cleanText(body.base64, 5_000_000);
      const contentType = cleanText(body.contentType, 80);
      const kind = body.kind === 'logo' ? 'logo' : 'gallery';
      if (!base64 || !['image/jpeg', 'image/png', 'image/webp'].includes(contentType)) {
        return error('Upload a PNG, JPEG or WebP image', 400);
      }
      const path = 'business-media/' + business!.id + '/' + crypto.randomUUID() +
        (contentType === 'image/png' ? '.png' : contentType === 'image/webp' ? '.webp' : '.jpg');
      const [saved] = await storage.write([{ path, content: base64, contentType }]);
      if (!saved) return error('Image upload failed', 500);
      const nextImages = kind === 'gallery'
        ? [...(business!.imagePaths || []), path].slice(-8)
        : business!.imagePaths || [];
      const [updated] = await db.tx.update(table, [{
        id: business!.id,
        record: kind === 'logo'
          ? { logoPath: path, updatedAt: new Date().toISOString() }
          : { imagePaths: nextImages, updatedAt: new Date().toISOString() },
      }], { patch: true });
      if (!updated) return error('Image saved but listing update failed', 500);
      const [{ url }] = await storage.url([path]);
      return json({ ok: true, path, url, kind });
    },
  ],

  'POST /api/businesses/:id/archive': [
    requireAuth(),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!isBusinessOwner(business, ctx.user!.userId)) return error('Business not found or access denied', 404);
      const [updated] = await db.tx.update(table, [{
        id: business!.id,
        record: { status: 'draft', updatedAt: new Date().toISOString() },
      }], { patch: true });
      return updated ? json({ ok: true }) : error('Could not archive listing', 500);
    },
  ],

  'GET /api/admin/businesses': [
    requireAuth(),
    requireRole('admin'),
    async (ctx) => {
      const page = await db.list<Business>(table, {
        limit: Math.min(Math.max(Number(ctx.query.limit || 100), 1), 100),
        nextToken: ctx.query.nextToken,
      });
      return json({
        items: page.items.map((business) => ({
          ...business,
          ownerUserId: undefined,
        })),
        nextToken: page.nextToken || null,
      });
    },
  ],

  'GET /api/admin/team': [
    requireAuth(),
    requireRole('admin'),
    async () => json(await roles.list()),
  ],

  'POST /api/admin/businesses/:id/review': [
    requireAuth(),
    requireRole('admin'),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!business) return error('Business not found', 404);
      const body = ctx.body as { decision?: string; reason?: string };
      if (!['publish', 'reject'].includes(body.decision || '')) return error('Choose publish or reject', 400);
      const patch = {
        status: body.decision === 'publish' ? 'published' : 'rejected',
        reviewedAt: new Date().toISOString(),
        reviewedBy: ctx.user!.userId,
        rejectionReason: cleanText(body.reason, 300),
        updatedAt: new Date().toISOString(),
      };
      const [updated] = await db.tx.update(table, [{
        id: business.id,
        record: patch,
      }], { patch: true });
      return updated ? json({ ok: true, status: patch.status }) : error('Review action failed', 500);
    },
  ],

  'POST /api/admin/businesses/:id/verify': [
    requireAuth(),
    requireRole('admin'),
    async (ctx) => {
      const business = await getBusiness(ctx.params.id);
      if (!business || business.status !== 'published') return error('Only published businesses can be verified', 400);
      const [updated] = await db.tx.update(table, [{
        id: business.id,
        record: { verified: !business.verified, updatedAt: new Date().toISOString() },
      }], { patch: true });
      return updated ? json({ ok: true, verified: !business.verified }) : error('Verification update failed', 500);
    },
  ],

  'POST /api/admin/team/invite': [
    requireAuth(),
    requireRole('owner'),
    async (ctx) => {
      const body = ctx.body as { email?: string };
      const email = cleanText(body.email, 160).toLowerCase();
      if (!email || !email.includes('@')) return error('Enter a valid email address', 400);
      try {
        const invite = await roles.invite({ email, role: 'admin', joinPath: '#/join' });
        return json({ emailed: invite.emailed, joinUrl: invite.emailed ? null : invite.joinUrl });
      } catch {
        return error('Administrator invitation could not be sent', 400);
      }
    },
  ],
});
