// Record request timing without logging credentials or personal calendar data.
module.exports = function logger(req, res, next) {
  const started = Date.now();
  res.on("finish", () => {
    console.log(req.method, req.path, res.statusCode, Date.now() - started + "ms");
  });
  next();
};
