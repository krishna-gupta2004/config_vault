const simpleGit = require('simple-git');
const path = require('path');
const fs = require('fs');
const logger = require('../utils/logger');

const REPO_PATH = path.resolve(process.env.GIT_REPO_PATH || './config-store');

let git;

const initRepo = async () => {
  if (!fs.existsSync(REPO_PATH)) {
    fs.mkdirSync(REPO_PATH, { recursive: true });
  }
  git = simpleGit(REPO_PATH);
  const isRepo = await git.checkIsRepo().catch(() => false);
  if (!isRepo) {
    await git.init();
    await git.addConfig('user.name', 'ConfigVault');
    await git.addConfig('user.email', 'configvault@system.local');
    // Initial commit
    const readmePath = path.join(REPO_PATH, 'README.md');
    fs.writeFileSync(readmePath, '# ConfigVault Store\nAuto-managed by ConfigVault.\n');
    await git.add('.');
    await git.commit('chore: initialize config store');
    logger.info('Git repo initialized at ' + REPO_PATH);
  } else {
    logger.info('Git repo found at ' + REPO_PATH);
  }
};

const commitConfig = async (service, environment, values, message, author = 'system') => {
  const dir = path.join(REPO_PATH, environment);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

  const filePath = path.join(dir, `${service}.json`);
  // Strip encrypted values for git storage (store masked version)
  const safeValues = Object.fromEntries(
    Object.entries(values).map(([k, v]) =>
      [k, typeof v === 'string' && v.startsWith('enc:') ? '[encrypted]' : v]
    )
  );
  fs.writeFileSync(filePath, JSON.stringify(safeValues, null, 2));

  await git.add('.');
  const commitMsg = `${message} [${author}] ${service}/${environment}`;
  const result = await git.commit(commitMsg, { '--allow-empty': null });
  const hash = result.commit || (await git.revparse(['HEAD'])).trim();
  logger.info(`Git commit: ${hash} - ${commitMsg}`);
  return hash;
};

const getHistory = async (service, environment, limit = 20) => {
  const filePath = path.join(environment, `${service}.json`);
  try {
    const log = await git.log({ file: filePath, maxCount: limit });
    return log.all.map(c => ({
      hash: c.hash,
      shortHash: c.hash.substring(0, 7),
      message: c.message,
      author: c.author_name,
      date: c.date,
    }));
  } catch {
    return [];
  }
};

const getAtCommit = async (service, environment, hash) => {
  const filePath = path.join(environment, `${service}.json`);
  try {
    const content = await git.show([`${hash}:${filePath}`]);
    return JSON.parse(content);
  } catch {
    return null;
  }
};

const getDiff = async (service, environment, hash1, hash2) => {
  const filePath = path.join(environment, `${service}.json`);
  try {
    return await git.diff([hash1, hash2, '--', filePath]);
  } catch {
    return '';
  }
};

const rollback = async (service, environment, hash, reason, author) => {
  const content = await getAtCommit(service, environment, hash);
  if (!content) throw new Error('Commit not found');
  return commitConfig(service, environment, content, `rollback: ${reason} (to ${hash.substring(0, 7)})`, author);
};

const getStats = async () => {
  try {
    const log = await git.log({ maxCount: 5 });
    const status = await git.status();
    return {
      totalCommits: (await git.log()).all.length,
      recentCommits: log.all.map(c => ({ hash: c.hash.substring(0, 7), message: c.message, date: c.date })),
      isClean: status.isClean(),
    };
  } catch {
    return { totalCommits: 0, recentCommits: [], isClean: true };
  }
};

module.exports = { initRepo, commitConfig, getHistory, getAtCommit, getDiff, rollback, getStats };
