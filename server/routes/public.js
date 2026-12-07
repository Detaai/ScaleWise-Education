const express = require('express');
const path = require('path');
const db = require('../db');
const { renderPage } = require('../render');

const router = express.Router();

function getPageBySlug(slug) {
  return db.prepare('SELECT * FROM pages WHERE slug = ?').get(slug);
}

function getSectionsForPage(pageId) {
  return db.prepare('SELECT * FROM sections WHERE page_id = ? ORDER BY position ASC').all(pageId);
}

function servePage(slug) {
  return (req, res) => {
    const page = getPageBySlug(slug);
    if (!page) return res.status(404).send('Page not found');
    const sections = getSectionsForPage(page.id);
    res.send(renderPage(page, sections));
  };
}

// Home page is served at both "/" and "/index.html" to match the original static URLs.
router.get(['/', '/index.html'], servePage('home'));

// Hidden admin shortcut: accessible only by direct URL and not in public navigation.
router.get(['/_admin', '/admin.html'], (req, res) => {
  res.redirect('/admin/login');
});

router.get('/adoption.html', (req, res) => {
  res.sendFile(path.join(__dirname, '..', '..', 'adoption.html'));
});

router.get('/test-home.html', (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, '..', '..', 'test-home.html'));
});

// Secret venomous-snake page: URL-only, not linked from navigation.
router.get(['/viper', '/viper.html'], (req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, '..', '..', 'viper.html'));
});

router.get(['/viper-booking', '/viper-booking.html'], (req, res) => {
  res.set('X-Robots-Tag', 'noindex, nofollow');
  res.sendFile(path.join(__dirname, '..', '..', 'viper-booking.html'));
});

// All other pages, keeping the original .html URLs so existing links keep working.
router.get('/:slug.html', (req, res, next) => {
  if (req.params.slug === '_admin' || req.params.slug === 'admin') return next();
  const page = getPageBySlug(req.params.slug);
  if (!page || page.slug === 'home') return next();
  const sections = getSectionsForPage(page.id);
  res.send(renderPage(page, sections));
});

module.exports = router;
