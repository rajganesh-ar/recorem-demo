declare module "word-extractor" { export default class WordExtractor { extract(src: string | Buffer): Promise<{ getBody(): string }> } }
