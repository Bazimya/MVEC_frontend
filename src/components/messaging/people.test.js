import test from 'node:test';
import assert from 'node:assert/strict';
import { nameOf, pictureOf, filterConversations, filtersFor, directoryTypes, dayLabel, listTime } from './people.js';

const me = 'me';
const shop = { id: 's', role: 'vendor', fullName: 'Jean', companyName: 'TechWorld', logoUrl: '/logo.png', avatarUrl: '/face.png' };
const buyer = { id: 'b', role: 'buyer', fullName: 'Marie', avatarUrl: '/marie.png' };
const admin = { id: 'a', role: 'super_admin', fullName: 'Nadia', avatarUrl: '/n.png' };
const chats = [shop, buyer, admin].map((p, i) => ({ id: String(i), participants: [{ id: me, role: 'vendor' }, p], unreadCount: i === 1 ? 2 : 0, lastMessage: i === 0 ? 'bulk price' : 'hello' }));

test('businesses show their business name and logo, people their own', () => {
  assert.equal(nameOf(shop, 'buyer'), 'TechWorld');
  assert.equal(pictureOf(shop, 'buyer'), '/logo.png');
  assert.equal(nameOf(buyer, 'vendor'), 'Marie');
  assert.equal(pictureOf(buyer, 'vendor'), '/marie.png');
});

test("an admin's name and photo are hidden behind Ikiguzi Support, except from admins", () => {
  assert.equal(nameOf(admin, 'buyer'), 'Ikiguzi Support');
  assert.equal(pictureOf(admin, 'buyer'), '');
  assert.equal(nameOf(admin, 'super_admin'), 'Nadia');
});

test('filters and search narrow the conversation list', () => {
  const run = (filter, query = '') => filterConversations(chats, { filter, query, myId: me, viewerRole: 'vendor' }).map((c) => c.id);
  assert.deepEqual(run('all'), ['0', '1', '2']);
  assert.deepEqual(run('unread'), ['1']);
  assert.deepEqual(run('buyer'), ['1']);
  assert.deepEqual(run('all', 'techworld'), ['0']);
  assert.deepEqual(run('all', 'bulk'), ['0']);
  assert.deepEqual(run('all', 'nadia'), [], "support is not findable by the admin's own name");
  assert.deepEqual(filtersFor(chats, me).map(([k]) => k), ['all', 'unread', 'vendor', 'buyer', 'super_admin']);
});

test('buyers are not offered a directory of other buyers', () => {
  assert.equal(directoryTypes({ role: 'buyer' }).some(([k]) => k === 'buyer'), false);
  assert.equal(directoryTypes({ role: 'vendor' }).some(([k]) => k === 'buyer'), true);
});

test('days and list times read naturally', () => {
  const now = new Date(2026, 11, 3, 15, 0);
  assert.equal(dayLabel(new Date(2026, 11, 3, 9, 0), now), 'Today');
  assert.equal(dayLabel(new Date(2026, 11, 2, 23, 0), now), 'Yesterday');
  assert.match(dayLabel(new Date(2025, 4, 12), now), /2025/);
  assert.equal(listTime(new Date(2026, 11, 3, 9, 5), now), '09:05');
  assert.equal(listTime(null, now), '');
});
