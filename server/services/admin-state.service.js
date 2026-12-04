'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { randomBytes } = require('node:crypto');
const { ProblemError, badRequest } = require('../errors');
const { record, validateContent, mergeHistory } = require('./admin-content');

const filename = path.resolve(process.env.IDSC_ADMIN_STORE || path.join(__dirname, '..', 'storage', 'admin-content.json'));
const {news}=require('../data/news.data');
const {pulse}=require('../data/home.data');
const initialPosts = [
  ...news.map(p=>({id:p.id,kind:'news',title:p.title,description:p.summary,category:p.category,date:p.publishedOn,status:'Published',url:p.url || '',image:p.image?.url || '',prototypeOnly:true})),
  ...pulse.items.map(p=>({id:p.id,kind:'pulse',title:p.title,description:p.summary,category:'General',date:p.postedOn,status:'Published',url:p.url || '',image:p.image?.url || '',prototypeOnly:true})),
];
const defaults = Object.freeze({ revision: 0, posts: initialPosts, deletedPosts: [], pages: {}, hiddenPages: [], hiddenPreviews: [], hiddenHeroIds: [], history: [], links: {}, tuitionOverrides: {rows:{},miscellaneous:{}}, profile: {name:'Administrator',email:''}, enrollmentEdit: null, enrollmentHidden:false, ctaEdit:null, featuredPostId:null });
let cache;
function read() {
  if (cache) return structuredClone(cache);
  try {
    const data = JSON.parse(fs.readFileSync(filename,'utf8'));
    if (!record(data) || (Object.hasOwn(data, 'revision') && (!Number.isSafeInteger(data.revision) || data.revision < 0))) {
      throw new Error('Invalid saved admin content.');
    }
    cache = { ...structuredClone(defaults), ...data };
  } catch(err) {
    if (err.code !== 'ENOENT') throw err;
    cache = structuredClone(defaults);
  }
  return structuredClone(cache);
}
const revisionConflict = () => new ProblemError(409, 'Another session saved newer content. Reload the saved content before editing again.');

function prepareSave(current, next) {
  if (!record(next) || !Number.isSafeInteger(next.revision) || next.revision < 0) {
    throw badRequest('A valid content revision is required.');
  }
  if (next.revision !== current.revision) {
    throw revisionConflict();
  }
  const candidate = { ...current, ...next };
  return {
    revision: current.revision + 1,
    ...validateContent(candidate),
    history: mergeHistory(current.history, candidate.history),
  };
}
function save(next) {
  const validated = prepareSave(read(), next);
  fs.mkdirSync(path.dirname(filename),{recursive:true,mode:0o700});
  const temp = filename + '.' + process.pid + '.' + randomBytes(6).toString('hex') + '.tmp';
  try {
    fs.writeFileSync(temp,JSON.stringify(validated,null,2),{mode:0o600,flag:'wx'});
    fs.renameSync(temp,filename);
  } finally { try { fs.unlinkSync(temp); } catch {} }
  cache = validated;
  return read();
}
module.exports = {read,save,prepareSave,revisionConflict};
