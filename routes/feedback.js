const { registerCuratedPostRoutes } = require('../lib/curatedPostRoutes');

/**
 * Registers REST and media endpoints for Dream Course Participant Feedback
 * ("ڕاو سەرنجی بەشداربوانی خولەکانی زانستی تەعبیر").
 */
function registerFeedbackRoutes(app, deps) {
  registerCuratedPostRoutes(app, {
    basePath: '/api/feedback',
    listKey: 'feedbacks',
    itemKey: 'feedback',
    socketPrefix: 'feedback',
    fetchError: 'هەڵە لە هێنانی ڕاو سەرنجەکان',
    forbiddenError: 'تەنها مامۆستا ئازاد دەسەڵاتی بڵاوکردنەوە و بەڕێوەبردنی ڕاو سەرنجی بەشداربوانی هەیە',
    createError: 'هەڵە ڕوویدا لە بڵاوکردنەوەی ڕاو سەرنج',
    reactError: 'Error reacting to feedback post'
  }, {
    model: deps.feedbackDb,
    users: deps.users,
    jwtSecret: deps.jwtSecret,
    upload: deps.upload,
    optimizeSingleFile: deps.optimizeSingleFile,
    scheduleSearchReindex: deps.scheduleSearchReindex,
    io: deps.io
  });
}

module.exports = { registerFeedbackRoutes };
