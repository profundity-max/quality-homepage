'use strict';

function createWecomClient({
  corpId = '',
  agentId = '',
  secret = '',
  apiBase = 'https://qyapi.weixin.qq.com',
  fetchImpl = globalThis.fetch,
  now = () => Date.now(),
} = {}) {
  const base = String(apiBase || 'https://qyapi.weixin.qq.com').replace(/\/+$/, '');
  const normalizedCorpId = String(corpId || '').trim();
  const normalizedAgentId = String(agentId || '').trim();
  const normalizedSecret = String(secret || '').trim();
  const configured = Boolean(normalizedCorpId && normalizedAgentId && normalizedSecret);
  let cachedToken = '';
  let cachedExpiresAt = 0;

  async function readJson(response, action) {
    const body = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(`企业微信${action}失败：HTTP ${response.status}`);
    }
    if (body && Number(body.errcode) && Number(body.errcode) !== 0) {
      throw new Error(`企业微信${action}失败：${body.errmsg || `errcode ${body.errcode}`}`);
    }
    return body;
  }

  async function getAccessToken() {
    if (!configured) throw new Error('企业微信应用未配置（需要 CorpID、AgentID 和 Secret）');
    if (typeof fetchImpl !== 'function') throw new Error('当前运行环境不支持 fetch');
    if (cachedToken && now() < cachedExpiresAt) return cachedToken;
    const url = new URL(`${base}/cgi-bin/gettoken`);
    url.searchParams.set('corpid', normalizedCorpId);
    url.searchParams.set('corpsecret', normalizedSecret);
    const body = await readJson(await fetchImpl(url.toString(), { method: 'GET' }), '获取访问令牌');
    if (!body.access_token) throw new Error('企业微信获取访问令牌失败：未返回 access_token');
    const expiresIn = Math.max(60, Number(body.expires_in) || 7200);
    cachedToken = String(body.access_token);
    cachedExpiresAt = now() + Math.max(30, expiresIn - 300) * 1000;
    return cachedToken;
  }

  async function sendTextCard({ touser, title, description, url, btntxt = '查看预警明细' }) {
    if (!configured) throw new Error('企业微信应用未配置（需要 CorpID、AgentID 和 Secret）');
    const userId = String(touser || '').trim();
    if (!userId) throw new Error('企业微信接收人 UserID 为空');
    const token = await getAccessToken();
    const endpoint = new URL(`${base}/cgi-bin/message/send`);
    endpoint.searchParams.set('access_token', token);
    const payload = {
      touser: userId,
      msgtype: 'textcard',
      agentid: Number(normalizedAgentId),
      textcard: {
        title: String(title || '库存预警汇总'),
        description: String(description || ''),
        url: String(url || ''),
        btntxt: String(btntxt || '查看预警明细').slice(0, 16),
      },
    };
    return readJson(await fetchImpl(endpoint.toString(), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(payload),
    }), '发送应用消息');
  }

  return {
    configured,
    getAccessToken,
    sendTextCard,
  };
}

module.exports = { createWecomClient };
