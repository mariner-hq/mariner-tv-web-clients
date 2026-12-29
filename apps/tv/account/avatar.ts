export function isAvatar(key: string | null | undefined): key is string {
  return !!key && /^(?:[1-9]|[12]\d|3[0-9]|(?:[1-9]|[12]\d|30)-1|(?:[1-9]|10|1[2-5])-2)$/.test(key)
}
