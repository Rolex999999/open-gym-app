// A time zone with summer time, so days of 23 and 25 hours are tested on every computer.
module.exports = async () => {
  process.env.TZ = 'Europe/Berlin';
};
