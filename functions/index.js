const functions = require('firebase-functions/v1').region('europe-west1')
const admin = require('firebase-admin')

admin.initializeApp()

// Export each module's functions with europe-west1 region
const session = require('./session')
const grouping = require('./grouping')
const ai = require('./ai')
const users = require('./users')

const participantPublic = require('./participantPublic')
exports.syncParticipantPublic = participantPublic.syncParticipantPublic
exports.ensureGroupRoster = participantPublic.ensureGroupRoster
exports.serverClock = participantPublic.serverClock
exports.joinSession = session.joinSession
exports.ensureGroupProgress = session.ensureGroupProgress
exports.advancePhase = session.advancePhase
exports.removeParticipant = session.removeParticipant
exports.deleteSessionDeep = session.deleteSessionDeep
exports.autoGroupParticipants = grouping.autoGroupParticipants
exports.handleStragglers = grouping.handleStragglers
exports.sendAIMessage = ai.sendAIMessage
exports.saveAISettings = ai.saveAISettings
exports.onParticipantUpdated = session.onParticipantUpdated
exports.listRegisteredUsers = users.listRegisteredUsers
exports.deleteAllRegisteredUsers = users.deleteAllRegisteredUsers
exports.deleteRegisteredUser = users.deleteRegisteredUser

exports.resumePlatformParticipant = require('firebase-functions/v2/https').onCall({region:'europe-west1',invoker:'public'},require('./platform-resume.cjs').handler({admin,db:admin.firestore(),HttpsError:require('firebase-functions/v2/https').HttpsError}));
