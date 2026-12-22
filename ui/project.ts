/** WinOrchard's home on GitHub, for every link and for the release notes. */
export const REPOSITORY = 'nqble/winorchard';
export const REPOSITORY_URL = `https://github.com/${REPOSITORY}`;

export function releaseUrl(version: string): string {
  return `${REPOSITORY_URL}/releases/tag/v${version}`;
}
