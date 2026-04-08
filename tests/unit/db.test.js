import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestMemDb } from '../helpers/db.js';

describe('memory db v2', () => {
  let db;
  beforeEach(() => { db = createTestMemDb(); });

  describe('write', () => {
    it('creates a memory and returns id', () => {
      const r = db.write({ content: 'gateway restart command' });
      assert.ok(r.id);
      assert.equal(r.status, 'created');
    });

    it('deduplicates by content hash', () => {
      db.write({ content: 'same content' });
      const r2 = db.write({ content: 'same content' });
      assert.equal(r2.status, 'duplicate');
    });

    it('stores space tags (project/topic/hall)', () => {
      const r = db.write({ content: 'test', project: 'news-v2', topic: 'translation', hall: 'facts' });
      const mem = db.getById(r.id);
      assert.equal(mem.project, 'news-v2');
      assert.equal(mem.topic, 'translation');
      assert.equal(mem.hall, 'facts');
    });

    it('rejects invalid hall values', () => {
      const r = db.write({ content: 'bad hall', hall: 'invalid' });
      const mem = db.getById(r.id);
      assert.equal(mem.hall, null);
    });

    it('accepts all valid hall values', () => {
      for (const hall of ['facts', 'events', 'discoveries', 'preferences', 'advice']) {
        const r = db.write({ content: `hall ${hall}`, hall });
        assert.equal(db.getById(r.id).hall, hall);
      }
    });
  });

  describe('search with filters', () => {
    beforeEach(() => {
      db.write({ content: 'news translation cost', project: 'news-v2', topic: 'translation', hall: 'facts' });
      db.write({ content: 'news format rules', project: 'news-v2', topic: 'format', hall: 'preferences' });
      db.write({ content: 'ops deploy script', project: 'ops-scripts', hall: 'facts' });
    });

    it('filters by project', () => {
      const results = db.search('news', 10, 0, { project: 'news-v2' });
      assert.ok(results.length >= 1);
      assert.ok(results.every(r => r.project === 'news-v2'));
    });

    it('filters by hall', () => {
      const results = db.search('news', 10, 0, { hall: 'facts' });
      assert.ok(results.every(r => r.hall === 'facts'));
    });

    it('no filters returns all matches', () => {
      const results = db.search('news', 10);
      assert.ok(results.length >= 2);
    });
  });

  describe('inferProject', () => {
    it('returns most frequent recent project', () => {
      db.write({ content: 'a1', agentId: 'main', project: 'news-v2' });
      db.write({ content: 'a2', agentId: 'main', project: 'news-v2' });
      db.write({ content: 'a3', agentId: 'main', project: 'ops' });
      assert.equal(db.inferProject('main'), 'news-v2');
    });

    it('returns null when no projects', () => {
      db.write({ content: 'no project', agentId: 'main' });
      assert.equal(db.inferProject('main'), null);
    });
  });

  describe('getStats', () => {
    it('returns complete statistics', () => {
      db.write({ content: 'a', project: 'p1', hall: 'facts' });
      db.write({ content: 'b', project: 'p1', hall: 'events' });
      db.write({ content: 'c', project: 'p2', hall: 'facts' });
      const stats = db.getStats();
      assert.equal(stats.total, 3);
      assert.equal(stats.by_project['p1'], 2);
      assert.equal(stats.by_project['p2'], 1);
      assert.equal(stats.by_hall['facts'], 2);
      assert.ok(stats.health.db_size_kb >= 0);
    });
  });

  describe('exportProject', () => {
    it('returns memories for a project', () => {
      db.write({ content: 'export me', project: 'test-proj', topic: 'a', hall: 'facts' });
      db.write({ content: 'not me', project: 'other' });
      const rows = db.exportProject('test-proj');
      assert.equal(rows.length, 1);
      assert.equal(rows[0].content, 'export me');
    });
  });

  describe('updateTags', () => {
    it('updates space tags on existing memory', () => {
      const r = db.write({ content: 'tag me' });
      db.updateTags(r.id, 'my-project', 'my-topic', 'facts');
      const mem = db.getById(r.id);
      assert.equal(mem.project, 'my-project');
      assert.equal(mem.topic, 'my-topic');
      assert.equal(mem.hall, 'facts');
    });
  });

  describe('backward compat', () => {
    it('write without space tags works', () => {
      const r = db.write({ content: 'old style' });
      const mem = db.getById(r.id);
      assert.equal(mem.project, null);
      assert.equal(mem.topic, null);
      assert.equal(mem.hall, null);
    });

    it('search without filters works', () => {
      db.write({ content: 'searchable item' });
      const results = db.search('searchable');
      assert.ok(results.length >= 1);
    });
  });
});
