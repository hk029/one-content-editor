export function localRequest(req, header = 'x-studio-images') {
  const { remoteAddress, localPort } = req.socket
  const host = req.headers.host
  return (
    ['127.0.0.1', '::1', '::ffff:127.0.0.1'].includes(remoteAddress) &&
    ['127.0.0.1', 'localhost', '[::1]'].some((name) => host === name + ':' + localPort) &&
    req.headers.origin === (req.socket.encrypted ? 'https://' : 'http://') + host &&
    req.method === 'POST' &&
    req.headers[header] === '1'
  )
}
