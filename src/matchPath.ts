import { pathToRegexp, type Key } from "path-to-regexp";
import { type PathMatch } from "./types";

/**
 * Matches a URL pathname to a path.
 */
export function matchPath<
  Params extends Record<string, any> = Record<string, any>
>(
  pathname: string,
  path: string,
  options?: { exact?: boolean; strict?: boolean; sensitive?: boolean }
): PathMatch<Params> | null {
  const { exact = true, strict = false, sensitive = false } = options ?? {};
  const paths = [path];

  return paths.reduce<PathMatch<Params> | null>((matched, path) => {
    if (!path && path !== "") return null;
    if (matched) return matched;

    const { regexp, keys } = compilePath(path, {
      end: exact,
      strict,
      sensitive,
    });
    const match = regexp.exec(pathname);

    if (!match) return null;

    const [url, ...values] = match;
    const isExact = pathname === url;

    if (exact && !isExact) return null;

    const params = keys.reduce<Record<string, any>>((memo, key, index) => {
      let value: string | number = values[index];
      if (isNumeric(value)) value = Number(value);
      memo[key.name] = value;
      return memo;
    }, {}) as Params;

    return {
      path,
      url: path === "/" && url === "" ? "/" : url,
      isExact,
      params,
    };
  }, null);
}

function compilePath(
  path: string,
  options: {
    end: boolean;
    strict: boolean;
    sensitive: boolean;
  }
): PathCacheEntry {
  const cacheKey = `${options.end}${options.strict}${options.sensitive}`;
  const pathCache = cache[cacheKey] || (cache[cacheKey] = {});

  if (pathCache[path]) return pathCache[path];

  const keys: Key[] = [];
  const regexp = pathToRegexp(path, keys, options);
  const result: PathCacheEntry = { regexp, keys };

  if (cacheCount < cacheLimit) {
    pathCache[path] = result;
    cacheCount++;
  }

  return result;
}

function isNumeric(str: unknown): str is string {
  return typeof str === "string" && NUM_REGEX.test(str);
}

const cache: Record<string, PathCache> = {};
const cacheLimit = 10000;
let cacheCount = 0;

const NUM_REGEX = /^\d+(\.\d+)?$/;

type PathCacheEntry = {
  regexp: RegExp;
  keys: Key[];
};

type PathCache = Record<string, PathCacheEntry>;
