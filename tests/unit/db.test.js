import { describe, it, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { createTestMemDb } from '../helpers/db.js';

describe('memory db', () => {
  let db;

  beforeEach(() => {
    db = createTestMemDb();
  });

  describe('write', () => {
    it('creates a memory and returns id', () => {
      const r = db.write({ content: 'gateway restart: launchctl stop/start' });
      assert.ok(r.id);
      assert.equal(r.status, 'created');
    });

    it('deduplicates by content hash', () => {
      db.write({ content: 'same content' });
      const r2 = db.write({ content: 'same content' });
      assert.equal(r2.status, 'duplicate');
      assert.equal(r2.id, null);
    });

    it('stores tags and importance', () => {
      const r = db.write({ content: 'test', tags: 'ops,debug', importance: 8 });
      const mem = db.getById(r.id);
      assert.equal(mem.tags, 'ops,debug');
      assert.equal(mem.importance, 8);
    });

    it('stores agent_id', () => {
      const r = db.write({ content: 'from ops', agentId: 'ops' });
      const mem = db.getById(r.id);
      assert.equal(mem.agent_id, 'ops');
    });
  });

  describe('search', () => {
    it('finds memories by keyword', () => {
      db.write({ content: 'OpenClaw gateway restart command' });
      db.write({ content: 'feishu bot configuration guide' });
      const results = db.search('gateway restart');
      assert.ok(results.length >= 1);
      assert.ok(results[0].content.includes('gateway'));
    });

    it('returns empty for no match', () => {
      db.write({ content: 'hello world' });
      const results = db.search('nonexistent xyz');
      assert.equal(results.length, 0);
    });

    it('respects limit', () => {
      for (let i = 0; i < 10; i++) {
        db.write({ content: `memory item ${i} about testing` });
      }
      const results = db.search('testing', 3);
      assert.ok(results.length <= 3);
    });

    it('filters by min_importance', () => {
      db.write({ content: 'low importance test item', importance: 2 });
      db.write({ content: 'high importance test item', importance: 9 });
      const results = db.search('test item', 10, 5);
      assert.ok(results.every(r => r.importance >= 5));
    });

    it('updates access_count on search', () => {
      const r = db.write({ content: 'access tracking test' });
      db.search('access tracking');
      const mem = db.getById(r.id);
      assert.equal(mem.access_count, 1);
    });
  });

  describe('remove', () => {
    it('deletes by id', () => {
      const r = db.write({ content: 'to delete' });
      const del = db.remove(r.id);
      assert.equal(del.deleted, true);
      assert.equal(db.getById(r.id), undefined);
    });

    it('returns false for nonexistent id', () => {
      const del = db.remove(99999);
      assert.equal(del.deleted, false);
    });
  });

  describe('count and recent', () => {
    it('counts memories', () => {
      assert.equal(db.count(), 0);
      db.write({ content: 'one' });
      db.write({ content: 'two' });
      assert.equal(db.count(), 2);
    });

    it('returns recent memories', () => {
      db.write({ content: 'first' });
      db.write({ content: 'second' });
      db.write({ content: 'third' });
      const recent = db.recent(2);
      assert.equal(recent.length, 2);
      assert.equal(recent[0].content, 'third');
    });
  });

  describe('byAgent', () => {
    it('filters by agent_id', () => {
      db.write({ content: 'from main', agentId: 'main' });
      db.write({ content: 'from ops', agentId: 'ops' });
      const results = db.byAgent('ops', 10);
      assert.equal(results.length, 1);
      assert.equal(results[0].content, 'from ops');
    });
  });
});
