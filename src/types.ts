export type PathMatch<
  Params extends Record<string, any> = Record<string, any>
> = {
  isExact: boolean;
  params: Params;
  path: string;
  url: string;
};
