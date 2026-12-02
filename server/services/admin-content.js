'use strict';

const { badRequest } = require('../errors');

const text = max => value => typeof value === 'string' && value.length <= max;
const short = text(250);
const description = text(5000);
const boolean = value => typeof value === 'boolean';
const amount = value => typeof value === 'number' && Number.isFinite(value) && value >= 0 && value <= Number.MAX_SAFE_INTEGER;
const id = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,120}$/.test(value);
const postKinds = new Set(['news', 'hero', 'pulse']);
const linkNames = new Set(['News', 'IDSC Pulse', 'Faculty', 'Registrar', 'Student Portal', 'Library', 'Finance', 'Clinic', 'Inventory']);
const reserved = new Set(['__proto__', 'constructor', 'prototype']);

function record(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function invalid(name) {
  throw badRequest('Invalid ' + name + '.');
}

function fields(value, validators, name) {
  if (!record(value)) invalid(name);
  return Object.fromEntries(Object.entries(validators).flatMap(([key, validate]) => {
    if (!Object.hasOwn(value, key)) return [];
    if (!validate(value[key])) invalid(name + ' ' + key);
    return [[key, value[key]]];
  }));
}

function map(value, limit, name, read) {
  if (!record(value) || Object.keys(value).length > limit) invalid(name);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => {
    if (!key || reserved.has(key) || !short(key)) invalid(name);
    return [key, read(item, key)];
  }));
}

function list(value, limit, validate, name) {
  if (!Array.isArray(value) || value.length > limit || !value.every(validate)) invalid(name);
  return value;
}

function webUrl(value, allowHttp = () => false) {
  if (!text(2048)(value) || !/^https?:\/\//i.test(value) || /[\s\\]/.test(value)) return false;
  try {
    const url = new URL(value);
    return !url.username && !url.password && (url.protocol === 'https:' || allowHttp(url));
  } catch {
    return false;
  }
}

function internalPath(value) {
  return text(2048)(value) && /^\/(?!\/)/.test(value) && !/[\u0000-\u0020\u007f\\]/.test(value);
}

function imageUrl(value) {
  return value === '' || (text(1_800_000)(value) && (
    webUrl(value) || (internalPath(value) && value.startsWith('/assets/')) ||
    /^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(value)
  ));
}

function date(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const timestamp = Date.parse(value);
  return Number.isFinite(timestamp) && new Date(timestamp).toISOString().slice(0, 10) === value;
}

function posts(value) {
  list(value, 200, record, 'posts');
  const keys = new Set();
  const result = value.map(item => {
    const post = fields(item, {
      id, kind: kind => postKinds.has(kind),
      status: status => status === 'Published' || status === 'Draft',
      title: short, description: text(2000), category: short, date,
      url: url => url === '' || webUrl(url), image: imageUrl, prototypeOnly: boolean,
    }, 'post');
    const key = post.kind + ':' + post.id;
    if (!post.id || !post.kind || !post.status || !post.title?.trim() || !post.date ||
        post.description === undefined || post.url === undefined || post.image === undefined ||
        keys.has(key)) invalid('post fields');
    keys.add(key);
    return { category: 'General', prototypeOnly: false, ...post };
  });
  if (result.filter(post => post.kind === 'hero' && post.status === 'Published').length > 4) {
    throw badRequest('At most four published homepage stories are allowed.');
  }
  return result;
}

function enrollment(value) {
  if (value === null) return value;
  const content = fields(value, {
    headline: short, description, statusLabel: short, audience: short,
  }, 'enrollment');
  if (!Object.hasOwn(value, 'image')) return content;
  const image = value.image === null ? null : fields(value.image, { url: imageUrl, alt: short }, 'enrollment image');
  if (image && typeof image.url !== 'string') invalid('enrollment image URL');
  return { ...content, image };
}

function cta(value) {
  if (value === null) return value;
  if (!record(value)) invalid('enrollment CTA');
  const callToAction = fields(value.callToAction, { label: short, headline: short, description }, 'enrollment CTA');
  const actions = list(value.callToAction.actions, 2, record, 'enrollment CTA actions')
    .map(action => {
      const safe = fields(action, { label: short, href: internalPath }, 'enrollment CTA action');
      if (typeof safe.label !== 'string' || !safe.href) invalid('enrollment CTA action');
      return safe;
    });
  const support = fields(value.support, { label: short, title: short, description, phone: text(100) }, 'enrollment support');
  return { callToAction: { ...callToAction, actions }, support };
}

function tuition(value) {
  if (!record(value)) invalid('tuition overrides');
  const rows = map(value.rows, 200, 'tuition rows', (item, key) => {
    const year = Number(key.split('::').at(-1));
    if (!Number.isInteger(year) || year < 1 || year > 8 || !key.includes('::')) invalid('tuition year');
    const row = fields(item, {
      units: units => Number.isInteger(units) && units >= 0 && units <= 80,
      tuition: amount, miscellaneous: amount, laboratory: amount, research: amount,
    }, 'tuition row');
    if (Object.keys(row).length !== 5) invalid('tuition row');
    const total = row.tuition + row.miscellaneous + row.laboratory + row.research;
    if (!Number.isFinite(total) || total > Number.MAX_SAFE_INTEGER) invalid('tuition total');
    return { year, ...row, total };
  });
  const miscellaneous = map(value.miscellaneous, 100, 'miscellaneous fees', fee => {
    if (!amount(fee)) invalid('miscellaneous fee');
    return fee;
  });
  return { rows, miscellaneous };
}

function validateContent(value) {
  const links = map(value.links, linkNames.size, 'external links', (url, key) => {
    if (!linkNames.has(key)) invalid('external link name');
    const allowHttp = key === 'Clinic'
      ? address => ['localhost', '127.0.0.1'].includes(address.hostname)
      : () => true;
    if (url !== '' && !webUrl(url, allowHttp)) invalid(key + ' URL');
    return url;
  });
  if (!boolean(value.enrollmentHidden)) invalid('enrollment visibility');
  if (value.featuredPostId !== null && !id(value.featuredPostId)) invalid('featured post ID');
  return {
    posts: posts(value.posts),
    deletedPosts: list(value.deletedPosts, 2000, id, 'deleted posts'),
    hiddenPreviews: list(value.hiddenPreviews, 2000, id, 'hidden previews'),
    hiddenHeroIds: list(value.hiddenHeroIds, 2000, id, 'hidden hero posts'),
    hiddenPages: list(value.hiddenPages, 50, short, 'hidden pages'),
    pages: map(value.pages, 50, 'pages', page => fields(page, {
      title: short, description, image: imageUrl, descriptionRemoved: boolean,
    }, 'page')),
    links,
    tuitionOverrides: tuition(value.tuitionOverrides),
    profile: fields(value.profile, { name: short, email: short }, 'profile'),
    enrollmentEdit: enrollment(value.enrollmentEdit),
    enrollmentHidden: value.enrollmentHidden,
    ctaEdit: cta(value.ctaEdit),
    featuredPostId: value.featuredPostId,
  };
}

function mergeHistory(existing, submitted) {
  list(submitted, 1000, record, 'activity history');
  const knownIds = new Set(existing.map(item => item.id));
  const result = [];
  for (const entry of submitted) {
    if (knownIds.has(entry.id)) continue;
    const item = fields(entry, {
      id: value => Number.isFinite(value) || id(value), type: short, target: short,
    }, 'activity entry');
    if (item.id === undefined || !item.type || !item.target) invalid('activity entry');
    knownIds.add(item.id);
    result.push({ ...item, when: new Date().toISOString() });
  }
  return [...result, ...existing].slice(0, 500);
}

module.exports = { record, validateContent, mergeHistory };
