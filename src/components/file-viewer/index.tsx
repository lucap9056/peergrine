import { FileText, X } from "lucide-react";
import type React from "react";
import { useEffect, useState } from "react";
import { useLoader } from "#/components/global/loader";
import { useClient } from "#/lib/client-context";
import { useCryptoClient } from "#/lib/crypto-contxt";
import type { FileTransferEvent } from "#/lib/file-transfer";
import FileManager, {
  type FileDetail,
  type FileExistenceState,
  type FileManagerEvent,
  formatFileSize,
} from "#/lib/file-transfer/manager";
import * as m from "#/paraglide/messages.js";
import styles from "./style.module.scss";

interface FileTransferProgressInfo {
  id: string;
  name: string;
  size: number;
  rate: string;
}

const FileViewer: React.FC = () => {
  const cryptoClient = useCryptoClient();
  const { fileTransfer } = useClient();
  const { fileManager } = fileTransfer;
  const loader = useLoader();

  const [fileStorageEnabled, setFileStorageEnabled] = useState(
    fileManager.IsFileStorageEnabled,
  );
  const [fileDetail, setFileDetail] = useState<FileDetail>();
  const [fileExistenceState, setFileExistenceState] =
    useState<FileExistenceState>(FileManager.FileExistenceState.NotFound);
  const [fileOwner, setFileOwner] = useState(false);
  const [fileTransferProgressInfo, setFileTransferProgressInfo] =
    useState<FileTransferProgressInfo>();

  useEffect(() => {
    const fileStorageChangedHandler = (
      e: FileManagerEvent<"FileStorageChanged">,
    ) => {
      const { fileStorageName } = e.detail;
      setFileStorageEnabled(fileStorageName !== "");
    };

    const fileViewedHandler = (e: FileManagerEvent<"FileViewed">) => {
      setFileDetail(e.detail);

      fileManager
        .checkFileExistenceInStorage(e.detail.info.id)
        .then(setFileExistenceState)
        .catch(console.error);
    };

    const transferProgressedHandler = (
      e: FileTransferEvent<"TransferProgressed">,
    ) => {
      const { fileId, current, maximum } = e.detail.progress;
      const { owner } = e.detail;

      const file = fileManager.getFileById(fileId);

      if (file) {
        const { name, size } = file.info;

        const rate = `${((current / maximum) * 100).toFixed()}%`;

        setFileOwner(owner);

        setFileTransferProgressInfo({ id: fileId, name, size, rate });
      }
    };

    const transferCompletedHandler = (
      e: FileTransferEvent<"TransferCompleted" | "TransferCancelled">,
    ) => {
      const { fileId } = e.detail;

      setFileTransferProgressInfo((progress) => {
        if (progress && progress.id === fileId) {
          return undefined;
        }

        return progress;
      });

      setFileDetail((detail) => {
        if (detail && detail.info.id === fileId) {
          fileManager
            .checkFileExistenceInStorage(fileId)
            .then(setFileExistenceState)
            .catch(console.error);
        }

        return detail;
      });
    };

    fileManager.on("FileStorageChanged", fileStorageChangedHandler);
    fileManager.on("FileViewed", fileViewedHandler);

    fileTransfer.on("TransferProgressed", transferProgressedHandler);
    fileTransfer.on("TransferCompleted", transferCompletedHandler);
    fileTransfer.on("TransferCancelled", transferCompletedHandler);
    fileTransfer.on("TransferDenied", transferCompletedHandler);

    return () => {
      fileManager.off("FileStorageChanged", fileStorageChangedHandler);
      fileManager.off("FileViewed", fileViewedHandler);

      fileTransfer.off("TransferProgressed", transferProgressedHandler);
      fileTransfer.off("TransferCompleted", transferCompletedHandler);
      fileTransfer.off("TransferCancelled", transferCompletedHandler);
      fileTransfer.off("TransferDenied", transferCompletedHandler);
    };
  }, [fileManager, fileTransfer]);

  const handleDownloadFile = async () => {
    if (fileDetail) {
      const loading = loader.append();
      try {
        const fileCryptor = cryptoClient.newFileCryptor(
          fileDetail.channel.target.id,
        );
        await fileManager.downloadFile(fileCryptor, fileDetail.info.id);
      } catch (err) {
        console.error(err);
      } finally {
        loading.remove();
      }
    }
  };

  const handleClearFile = async () => {
    if (fileDetail) {
      const loading = loader.append();
      const { id } = fileDetail.info;
      try {
        await fileManager.ClearFileFromStorage(id);
      } catch (err) {
        console.error(err);
      } finally {
        fileManager
          .checkFileExistenceInStorage(id)
          .then(setFileExistenceState)
          .catch(console.error);
        loading.remove();
      }
    }
  };

  const handleRequestFile = () => {
    if (fileDetail) {
      const { channel, info } = fileDetail;
      fileTransfer.sendRequest(channel, info.id);
    }
  };

  const handleRetryFileRequest = () => {
    if (fileDetail) {
      const { channel, info } = fileDetail;

      fileManager.getFileChunkCountInStorage(info.id).then((count) => {
        fileTransfer.sendRequest(channel, info.id, count);
      });
    }
  };

  const handleCancelTransfer = () => {
    if (fileTransferProgressInfo) {
      fileTransfer.cancelTransferringRequest(fileTransferProgressInfo.id);
    }
  };

  const handleCloseFileViewer = () => {
    setFileDetail(undefined);
  };

  if (!fileDetail) return null;

  return (
    <div className={styles.file_viewer}>
      <div className={styles.main}>
        <div className={styles.name}>{fileDetail.info.name}</div>
        <div className={styles.icon}>
          <FileText size={64} />
        </div>
        <div className={styles.size}>
          {formatFileSize(fileDetail.info.size)}
        </div>

        {!fileStorageEnabled && (
          <div className={styles.message}>{m.file_storage_not_enabled()}</div>
        )}

        <div className={styles.options}>
          {fileStorageEnabled &&
            !fileDetail.file &&
            (fileExistenceState === FileManager.FileExistenceState.NotFound ? (
              <div className={styles.option} onClick={handleRequestFile}>
                {m.file_view_request()}
              </div>
            ) : (
              <>
                <div className={styles.option} onClick={handleClearFile}>
                  {m.file_view_clear()}
                </div>

                {fileExistenceState ===
                  FileManager.FileExistenceState.Exists && (
                  <div className={styles.option} onClick={handleDownloadFile}>
                    {m.file_view_download()}
                  </div>
                )}

                {fileExistenceState ===
                  FileManager.FileExistenceState.PartiallyExists && (
                  <div
                    className={styles.option}
                    onClick={handleRetryFileRequest}
                  >
                    {m.file_view_retry_request()}
                  </div>
                )}
              </>
            ))}
        </div>

        <div className={styles.close} onClick={handleCloseFileViewer}>
          <X size={20} />
        </div>
      </div>

      {fileTransferProgressInfo && (
        <div className={styles.file_transferring}>
          <div className={styles.file_transferring_main}>
            <div className={styles.file_transferring_info}>
              {fileTransferProgressInfo.name}(
              {formatFileSize(fileTransferProgressInfo.size)})
            </div>

            <div
              className={styles.file_transferring_progress_bar}
              data-rate={fileTransferProgressInfo.rate}
            >
              <div
                className={styles.file_transferring_progress_rate}
                style={{ width: fileTransferProgressInfo.rate }}
              ></div>
            </div>

            {fileOwner && (
              <div
                className={styles.file_transferring_cancel}
                onClick={handleCancelTransfer}
              >
                {m.file_view_cancel()}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

export default FileViewer;
