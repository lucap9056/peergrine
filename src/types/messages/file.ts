export class FileInfo {
    id: string;
    name: string;
    size: number;
    constructor(file: File) {
        this.id = self.crypto.randomUUID();
        this.name = file.name;
        this.size = file.size;
    }
}

export interface FileChunk {
    id: string
    index: number
    total: number
    file_id: string
    chunk_data: string
}

export const createFileChunk = (fileId: string, index: number, total: number, data: string): FileChunk => ({
    id: self.crypto.randomUUID(),
    index,
    total,
    file_id: fileId,
    chunk_data: data
});

export const isFileChunk = (obj: unknown): obj is FileChunk => (
    typeof obj === "object" &&
    obj !== null &&
    "id" in obj &&
    "index" in obj &&
    "total" in obj &&
    "file_id" in obj &&
    "chunk_data" in obj &&
    typeof obj.id === "string" &&
    typeof obj.index === "number" &&
    typeof obj.total === "number" &&
    typeof obj.file_id === "string" &&
    typeof obj.chunk_data === "string"
);