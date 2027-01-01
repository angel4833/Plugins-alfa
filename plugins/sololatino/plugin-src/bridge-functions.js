/// Host bridge functions aligned with the Hedon Haven QuickJS plugin contract.

async function httpRequest(url, headers) {
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "headers": headers || {}
  }));
  return JSON.parse(response);
}

// Extended POST bridge helpers for hosts (e.g. KinoYomi) that support method/body on httpRequest.
// GET-only hosts ignore method/body and perform a GET, which the caller detects cleanly.
async function httpPostJson(url, headers, jsonBody) {
  const mergedHeaders = Object.assign(
    { "Content-Type": "application/json;charset=UTF-8" },
    headers || {}
  );
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "method": "POST",
    "headers": mergedHeaders,
    "body": typeof jsonBody === "string" ? jsonBody : JSON.stringify(jsonBody || {})
  }));
  return JSON.parse(response);
}

async function httpPostForm(url, headers, formBody) {
  const mergedHeaders = Object.assign(
    { "Content-Type": "application/x-www-form-urlencoded" },
    headers || {}
  );
  const response = await sendMessage("httpRequest", JSON.stringify({
    "url": url,
    "method": "POST",
    "headers": mergedHeaders,
    "body": String(formBody || "")
  }));
  return JSON.parse(response);
}

function consoleLog(level, message) {
  sendMessage("consoleLog", JSON.stringify({
    "level": level,
    "message": String(message)
  }));
}

async function writeCacheFile(filePath, contentAsBytes) {
  const response = await sendMessage("writeCacheFile", JSON.stringify({
    "filePath": filePath,
    "contentAsBytes": contentAsBytes
  }));
  return JSON.parse(response);
}

async function readCacheFile(filePath) {
  const response = await sendMessage("readCacheFile", JSON.stringify({
    "filePath": filePath
  }));
  return JSON.parse(response);
}
