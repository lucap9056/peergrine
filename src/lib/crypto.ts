const RSA_CRYPTO_ALGORITHM = "RSA-OAEP";
const RSA_KEY_LENGTH = 2048;
const RSA_PUBLIC_EXPONENT = new Uint8Array([0x01, 0x00, 0x01]);
const RSA_HASH = "SHA-256";

const CRYPTO_ALGORITHM = "AES-GCM";
const KEY_LENGTH = 256;
const IV_LENGTH_BYTES = 12

function base64ToArrayBuffer(base64: string): ArrayBuffer {
    const binaryString = atob(base64);
    const bytes = new Uint8Array(binaryString.length);
    for (let i = 0; i < binaryString.length; i++) {
        bytes[i] = binaryString.charCodeAt(i);
    }
    return bytes.buffer;
}

function arrayBufferToBase64(buffer: ArrayBuffer): string {
    const bytes = new Uint8Array(buffer);
    let binaryString = "";
    for (let i = 0; i < bytes.byteLength; i++) {
        binaryString += String.fromCharCode(bytes[i]);
    }
    return btoa(binaryString);
}

export default class CryptoClient {
    public static readonly New = async (userId: string): Promise<CryptoClient> => {
        const secretKey = await crypto.subtle.generateKey(
            {
                name: CRYPTO_ALGORITHM,
                length: KEY_LENGTH,
            },
            true,
            ["encrypt", "decrypt"],
        );

        const rsa = await crypto.subtle.generateKey(
            {
                name: RSA_CRYPTO_ALGORITHM,
                modulusLength: RSA_KEY_LENGTH,
                publicExponent: RSA_PUBLIC_EXPONENT,
                hash: RSA_HASH,
            },
            true,
            ["encrypt", "decrypt"]
        );

        const publicKeyBuffer = await crypto.subtle.exportKey("spki", rsa.publicKey);
        const publicKeyStr = arrayBufferToBase64(publicKeyBuffer);
        const secretKeyBytes = await crypto.subtle.exportKey("raw", secretKey);

        return new CryptoClient(userId, secretKey, secretKeyBytes, rsa.privateKey, publicKeyStr);
    };

    private readonly textEncoder = new TextEncoder();
    private readonly textDecoder = new TextDecoder();
    private readonly sharedKeys: Map<string, CryptoKey> = new Map();
    private readonly secretKey: CryptoKey;
    private readonly secretKeyBytes: ArrayBuffer;
    private readonly privateKey: CryptoKey;
    private readonly publicKeyStr: string;

    constructor(userId: string, secretKey: CryptoKey, secretKeyBytes: ArrayBuffer, privateKey: CryptoKey, publicKeyStr: string) {
        this.secretKey = secretKey;
        this.sharedKeys.set(userId, secretKey);
        this.secretKeyBytes = secretKeyBytes;
        this.privateKey = privateKey;
        this.publicKeyStr = publicKeyStr;
    }

    public async importSecretKey(userId: string, encrypedSecretKey: string) {
        const encrypedSecretKeyBuffer = base64ToArrayBuffer(encrypedSecretKey);

        const privateKey = this.privateKey;

        const secretKeyBuffer = await crypto.subtle.decrypt(
            { name: RSA_CRYPTO_ALGORITHM },
            privateKey,
            encrypedSecretKeyBuffer,
        )

        const secretKey = await crypto.subtle.importKey(
            "raw",
            secretKeyBuffer,
            {
                name: CRYPTO_ALGORITHM,
            },
            true,
            ["encrypt", "decrypt"],
        );
        this.sharedKeys.set(userId, secretKey);
    }

    public removeSecretKey(userId: string) {
        this.sharedKeys.delete(userId);
    }

    public get PublicKey(): string {
        return this.publicKeyStr;
    }

    public async exportEncrypedSecretKey(publicKeyStr: string): Promise<string> {
        const secretKey = this.secretKeyBytes;

        const publicKeyBuffer = base64ToArrayBuffer(publicKeyStr);

        const publicKey = await crypto.subtle.importKey(
            "spki",
            publicKeyBuffer,
            {
                name: RSA_CRYPTO_ALGORITHM,
                hash: RSA_HASH,
            },
            true,
            ["encrypt"]
        );

        const encryptedData = await crypto.subtle.encrypt(
            { name: RSA_CRYPTO_ALGORITHM },
            publicKey,
            secretKey
        );

        return arrayBufferToBase64(encryptedData);
    }

    public async encryptText(
        userId: string,
        text: string,
    ): Promise<string> {
        const secretKey = this.sharedKeys.get(userId);
        if (!secretKey) {
            throw new Error("secret_key_not_found");
        }

        const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH_BYTES));
        const encodedText = this.textEncoder.encode(text);

        const ciphertextBuffer = await crypto.subtle.encrypt(
            {
                name: CRYPTO_ALGORITHM,
                iv: iv,
            },
            secretKey,
            encodedText,
        );

        const ciphertextArray = new Uint8Array(ciphertextBuffer);
        const combinedResult = new Uint8Array(iv.length + ciphertextArray.length);
        combinedResult.set(iv, 0);
        combinedResult.set(ciphertextArray, iv.length);

        return arrayBufferToBase64(combinedResult.buffer);
    }

    public async decryptText(combinedTextBase64: string, userId?: string): Promise<string> {
        const secretKey = userId ? this.sharedKeys.get(userId) : this.secretKey;
        if (!secretKey) {
            throw new Error("secret_key_not_found");
        }

        const combinedBuffer = base64ToArrayBuffer(combinedTextBase64);
        const combinedArray = new Uint8Array(combinedBuffer);

        if (combinedArray.length <= IV_LENGTH_BYTES) {
            throw new Error("invalid_ciphertext");
        }

        const iv = combinedArray.slice(0, IV_LENGTH_BYTES);
        const ciphertext = combinedArray.slice(IV_LENGTH_BYTES);

        const decryptedBuffer = await crypto.subtle.decrypt(
            {
                name: CRYPTO_ALGORITHM,
                iv: iv,
            },
            secretKey,
            ciphertext.buffer,
        );

        return this.textDecoder.decode(decryptedBuffer);
    }

    public newFileCryptor(userId: string = ""): FileCryptor {
        const secretKey = userId ? this.sharedKeys.get(userId) : this.secretKey;
        if (!secretKey) {
            throw new Error("secret_key_not_found");
        }
        return new FileCryptor(secretKey);
    }
}

export class FileCryptor {
    private readonly secretKey: CryptoKey;
    constructor(secretKey: CryptoKey) {
        this.secretKey = secretKey;
    }

    public async encryptBlob(blob: Blob): Promise<string> {
        const iv = crypto.getRandomValues(new Uint8Array(IV_LENGTH_BYTES));
        const arrayBuffer = await blob.arrayBuffer();

        const ciphertextBuffer = await crypto.subtle.encrypt(
            {
                name: CRYPTO_ALGORITHM,
                iv: iv,
            },
            this.secretKey,
            arrayBuffer,
        );

        const ciphertextArray = new Uint8Array(ciphertextBuffer);
        const combinedResult = new Uint8Array(iv.length + ciphertextArray.length);
        combinedResult.set(iv, 0);
        combinedResult.set(ciphertextArray, iv.length);

        return arrayBufferToBase64(combinedResult.buffer);
    }

    public async decryptBlob(combinedBlobBase64: string): Promise<ArrayBuffer> {
        const combinedBuffer = base64ToArrayBuffer(combinedBlobBase64);
        const combinedArray = new Uint8Array(combinedBuffer);

        if (combinedArray.length <= IV_LENGTH_BYTES) {
            throw new Error("invalid_ciphertext");
        }

        const iv = combinedArray.slice(0, IV_LENGTH_BYTES);
        const ciphertext = combinedArray.slice(IV_LENGTH_BYTES);

        return crypto.subtle.decrypt(
            {
                name: CRYPTO_ALGORITHM,
                iv: iv,
            },
            this.secretKey,
            ciphertext.buffer,
        );
    }
}