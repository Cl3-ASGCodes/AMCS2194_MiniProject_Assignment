const mail = require('../../services/mail');
module.exports = async (job) => mail.sendTemplate(job.data);
