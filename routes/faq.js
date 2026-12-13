const { registerCuratedPostRoutes } = require('../lib/curatedPostRoutes');

/**
 * Registers REST and media endpoints for the FAQ section ("وەڵامی پرسیارە باوەکان").
 */
function registerFaqRoutes(app, deps) {
  registerCuratedPostRoutes(app, {
    basePath: '/api/faq',
    listKey: 'faqs',
    itemKey: 'faq',
    socketPrefix: 'faq',
    fetchError: 'هەڵە لە هێنانی پرسیارە باوەکان',
    forbiddenError: 'تەنها مامۆستا ئازاد دەسەڵاتی بڵاوکردنەوە و بەڕێوەبردنی وەڵامی پرسیارە باوەکانی هەیە',
    createError: 'هەڵە ڕوویدا لە بڵاوکردنەوەی وەڵامی پرسیار',
    reactError: 'Error reacting to FAQ post'
  }, {
    model: deps.faqDb,
    users: deps.users,
    jwtSecret: deps.jwtSecret,
    upload: deps.upload,
    optimizeSingleFile: deps.optimizeSingleFile,
    scheduleSearchReindex: deps.scheduleSearchReindex,
    io: deps.io
  });
}

module.exports = { registerFaqRoutes };
