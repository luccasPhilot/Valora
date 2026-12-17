// Widget da tela de bloqueio do Valora para o Scriptable (iOS): quantas transações esperam na
// caixa "Para revisar". Instalação e testes em widgets/ios/README.md.

const BRAND_NAME = 'Valora';
const INLINE_SEPARATOR = ' · ';
const COUNT_PATH = '/api/v1/transactions/review-count';
const MAX_BADGE_COUNT = 99;
const STALE_AFTER_MS = 24 * 60 * 60 * 1000;
const REFRESH_AFTER_MS = 30 * 60 * 1000;
const REQUEST_TIMEOUT_SECONDS = 10;
const HTTP_OK = 200;
const CACHE_FILE_NAME = 'valora-review-count.json';
const PREVIEW_ADDRESS_KEY = 'valora-widget-address';
const ALERT_CANCELLED = -1;

const FAMILY_INLINE = 'accessoryInline';
const FAMILY_CIRCULAR = 'accessoryCircular';
const GLYPH_SIZE_POINTS = 22;
const BADGE_FONT_SIZE_POINTS = 20;
const BADGE_MINIMUM_SCALE = 0.6;
// Silhueta branca do símbolo (frontend/public/favicon.svg), 64 × 64 px, embutida para aparecer sem rede.
const GLYPH_PNG_BASE64 =
  'iVBORw0KGgoAAAANSUhEUgAAAEAAAABACAYAAACqaXHeAAAFZElEQVR42u2bS4gcVRSGv6rqEeMkWYzCoPEV0ahEXYxx4ZMQ3fgGQQWFkdkIIuJKQQyI4wsMSHAbERN8IFnJCK5MYhBENIkERE18oFHjKxMCI2Omu+t3MefKTVE9XdV1q8dJ+kIxTU/dxzn/f88599zTkSRO5RZzireBAgYKGChgoIBTujVOcvmiDt/rZFRAbAI7odu+oDktAYiWeCAUmeAC0g5KWZlhwj/A7H8DLFEFOMHb3nfnAJcBVwGXA1cAZwFnekqKgBngCHAI2L4UFZB4gg8DtwATwAZgRcmxti41BTjhlwFPAePABd7/U28rRBmb4BtA987tS0UBTpAUuBN4CVjrCS3PCHZrqb13AFjb8PZTVHAxyjz9FP5l4An7vmWMKBvLOGVtBtpVGRB5tFTNVn4b8KAJHvcYxDn0fwUuBo43bA+tBs5zvrFL8DBtFvRH4KgtyO3PTu6oyp5vAVtM+CYwVGE8h/4mc4cNJG1Sb+1PSbslPSJplSTsSbzPVR43zsM235yqtbakVNJ3koYlxZIiJC2XtEdSS9JxSc0uTytn8GlT5GpbdKOi8LGkSNJFkma9xVdpbt3j/hrdhGP2QpmJUuvT9L47Jun+AExwfbfauM1A6H8j6TRTME4BDq1tFSZLM/0mKzDBob/GGBkS/Xuy4GQnnKs4YepN9nSPSnCLeyMQ+m49e03O2J+vjklTU2Sap/ES6M8FRv/WvLVkJz5f0kyAidv29zdJI974i4X+Tk/OE+aMvQAhBn4CXss5afVyNm8Bo8BjNn5SoE8KrAEeKNinaELk2Q7nAvLotyoQC1Ib44ik0bz91yf0pxbahnEmTEyAX4BXArDAxe8jdnLTAueNOtF/ZuHY8ESNRPaMGHJpIBbMSDp3ARbUhf673YxwnBMrJxbvv2parMoCWeJisgMLQqPv5mgCG701FGIAHkorJf3soViVBXOSLslhQV3ov17EBXf6hwteHs8MGpqSof1+0S3XVQGu47CkQwFY4McGY54SQqPv+m8uGoAVCUomArNgKsOy0OgflXR2EfTzjGA2exIDb1r+LK6Y7Eis/x3Aes+4brQkR1oiLZfX2l6q67A3H2XcYCdbMB6YBbtt3HUBt1dqSZoyoXfXvJrT6lvAvgDBkcsf3gjcbGFyFCCf6FzfC+bC46JjFkmKukXfBbxnn6v6aYA/7NpqWUXh3dY5bLHEbJmMdVxib00BezI3M1XS3KMBhPfRfw74uyyjiqbFndAbgA89A0kAJkQB0D9oFyVp2fuKuKSF3QHsCmAL6Hg87Q395737glL2pMzFiGPBemBnIBYQwO3tA67xGFFbiYwzfruA9wOxIMTN0WSVGKLs1ZhjwRjwuXfTshjoJ8AnwPVe7qH2Iik38V5ziYvNgm6JluAMwDM0lwL7TSEhDFpZEHZYMFUpRO/1hjUGvgbeXkQWPBnAjfa8fx3tXjThoz7VCjQN/XcCBWU9K8Cx4IDF30kfWNCyU+NXwKMBTqeVq8T8GpxPgattkY2ahG9YvH8T8G0oBcQBQtk2cC9wzBbZDCh4auM1gC+BG0z4JFQhRhxggQnwA3A38/V3Qx5qqjCui/SGgA/M4n8fervFAd3SR8A6YLtHWRegtOy9NKfISt47LS+4Sgz1CeA24Pc6PE7IMjkfmSuBh4D7mK89Ktu+YP6Ocgsw57m64J4mdJ1gnDmUrACutec64ELmS1fPAE6396YN3f3Ax+bePvOErdXD1FUoGXs3xHnFy8uZvy1qAX+ZAe2URK01vqi7UtQvwky7WO7Ee69fRZh9rxaPcsLXvgnL/+AXI6rLmA1+MzRQwEABAwUMFDBQQPn2L2xe3XZdRXuAAAAAAElFTkSuQmCC';

const UNKNOWN = Object.freeze({ kind: 'unknown' });
const NOT_CONFIGURED = Object.freeze({ kind: 'not_configured' });

function countState(count) {
  return { kind: 'count', count };
}

function isReviewCount(candidate) {
  return Number.isInteger(candidate) && candidate >= 0;
}

function formatCount(count) {
  return count > MAX_BADGE_COUNT ? `${MAX_BADGE_COUNT}+` : String(count);
}

function formatBadge(state) {
  if (state.kind === 'not_configured') return '?';
  if (state.kind === 'unknown') return '–';
  if (state.count === 0) return '✓';
  return formatCount(state.count);
}

function formatInlineStatus(state) {
  if (state.kind === 'not_configured') return 'configurar';
  if (state.kind === 'unknown') return '–';
  if (state.count === 0) return 'tudo revisado';
  return `${formatCount(state.count)} para revisar`;
}

function formatInline(state) {
  return `${BRAND_NAME}${INLINE_SEPARATOR}${formatInlineStatus(state)}`;
}

/** O endereço vem do parâmetro do widget; sem `https://` ou `http://`, o widget não busca nada. */
function buildCountUrl(serverAddress) {
  if (typeof serverAddress !== 'string') return null;
  const trimmedAddress = serverAddress.trim();
  if (!/^https?:\/\//.test(trimmedAddress)) return null;
  return `${trimmedAddress.replace(/\/+$/, '')}${COUNT_PATH}`;
}

function parseCountResponse(body) {
  if (body === null || typeof body !== 'object') return null;
  return isReviewCount(body.count) ? body.count : null;
}

/** Sem a busca, vale o último número guardado por até 24 h: a sincronização roda uma vez por dia. */
function resolveDisplayState({ fetchedCount, cached, now }) {
  if (isReviewCount(fetchedCount)) return countState(fetchedCount);
  if (cached === null || typeof cached !== 'object') return UNKNOWN;
  if (!isReviewCount(cached.count) || !Number.isFinite(cached.fetchedAt)) return UNKNOWN;
  if (now - cached.fetchedAt > STALE_AFTER_MS) return UNKNOWN;
  return countState(cached.count);
}

// ---- Daqui para baixo, só no Scriptable (ListWidget, Request, FileManager...). ----

async function fetchReviewCount(countUrl) {
  const request = new Request(countUrl);
  request.timeoutInterval = REQUEST_TIMEOUT_SECONDS;
  try {
    const body = await request.loadJSON();
    if (request.response.statusCode !== HTTP_OK) return null;
    return parseCountResponse(body);
  } catch (error) {
    // Tailscale desligada ou servidor fora: o widget cai no último número guardado.
    console.warn(`Valora: o contador não respondeu (${error.name})`);
    return null;
  }
}

function cacheFilePath(fileManager) {
  return fileManager.joinPath(fileManager.documentsDirectory(), CACHE_FILE_NAME);
}

function readCachedCount(fileManager) {
  const path = cacheFilePath(fileManager);
  if (!fileManager.fileExists(path)) return null;
  try {
    return JSON.parse(fileManager.readString(path));
  } catch (error) {
    console.warn(`Valora: cache do contador ilegível (${error.name})`);
    return null;
  }
}

async function loadDisplayState(countUrl) {
  const fileManager = FileManager.local();
  const fetchedCount = await fetchReviewCount(countUrl);
  if (fetchedCount !== null) {
    const cache = { count: fetchedCount, fetchedAt: Date.now() };
    fileManager.writeString(cacheFilePath(fileManager), JSON.stringify(cache));
  }
  const cached = readCachedCount(fileManager);
  return resolveDisplayState({ fetchedCount, cached, now: Date.now() });
}

/** Na prévia dentro do Scriptable não existe parâmetro: o endereço é pedido uma vez e guardado. */
async function askPreviewAddress() {
  if (Keychain.contains(PREVIEW_ADDRESS_KEY)) return Keychain.get(PREVIEW_ADDRESS_KEY);
  const alert = new Alert();
  alert.title = 'Endereço do Valora';
  alert.message = 'O mesmo que você abre no navegador, como https://valora.seu-tailnet.ts.net';
  alert.addTextField('https://');
  alert.addAction('Salvar');
  alert.addCancelAction('Cancelar');
  if ((await alert.presentAlert()) === ALERT_CANCELLED) return null;
  const address = alert.textFieldValue(0);
  if (buildCountUrl(address) !== null) Keychain.set(PREVIEW_ADDRESS_KEY, address.trim());
  return address;
}

function addCircularContent(widget, state) {
  widget.addAccessoryWidgetBackground = true;
  widget.addSpacer();
  const glyph = widget.addImage(Image.fromData(Data.fromBase64String(GLYPH_PNG_BASE64)));
  glyph.imageSize = new Size(GLYPH_SIZE_POINTS, GLYPH_SIZE_POINTS);
  glyph.tintColor = Color.white();
  glyph.centerAlignImage();
  const badge = widget.addText(formatBadge(state));
  badge.font = Font.boldRoundedSystemFont(BADGE_FONT_SIZE_POINTS);
  badge.lineLimit = 1;
  badge.minimumScaleFactor = BADGE_MINIMUM_SCALE;
  badge.centerAlignText();
  widget.addSpacer();
}

/** Formato desconhecido (tela inicial, retangular) cai no circular. */
function buildWidget(state, widgetFamily) {
  const widget = new ListWidget();
  if (widgetFamily === FAMILY_INLINE) {
    widget.addText(formatInline(state));
  } else {
    addCircularContent(widget, state);
  }
  widget.refreshAfterDate = new Date(Date.now() + REFRESH_AFTER_MS);
  return widget;
}

async function runScriptable() {
  const serverAddress = config.runsInWidget ? args.widgetParameter : await askPreviewAddress();
  const countUrl = buildCountUrl(serverAddress);
  const state = countUrl === null ? NOT_CONFIGURED : await loadDisplayState(countUrl);
  if (config.runsInWidget) {
    Script.setWidget(buildWidget(state, config.widgetFamily));
  } else {
    await buildWidget(state, FAMILY_CIRCULAR).presentAccessoryCircular();
    await buildWidget(state, FAMILY_INLINE).presentAccessoryInline();
  }
  Script.complete();
}

if (typeof ListWidget !== 'undefined') {
  runScriptable();
}

if (typeof module !== 'undefined') {
  module.exports = {
    NOT_CONFIGURED,
    UNKNOWN,
    buildCountUrl,
    countState,
    formatBadge,
    formatInline,
    parseCountResponse,
    resolveDisplayState,
  };
}
