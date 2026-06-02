import type React from "react";
import { useRef, useState } from "react";
import styles from "./style.module.scss";

interface Props {
  options: string[];
  value: string;
  onUpdate: (option: string) => void;
}

const Select: React.FC<Props> = ({ options, value, onUpdate }) => {
  const [visibled, setVisibled] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const [style, setStyle] = useState<React.CSSProperties>({});

  const handleToggleDropdown = () => {
    const visible = !visibled;

    if (visible) {
      const menu = menuRef.current;
      if (menu) {
        const height = `${menu.scrollHeight}px`;
        setStyle({ height });
      }
    } else {
      setStyle({ height: 0 });
    }
    setVisibled(visible);
  };

  const handleSelectOption = (option: string) => {
    onUpdate(option);
    handleToggleDropdown();
  };

  return (
    <div className={styles.select}>
      <div className={styles.select_selection} onClick={handleToggleDropdown}>
        {value}
      </div>

      <div
        className={styles.select_menu}
        ref={menuRef}
        style={style}
        data-visibled={visibled}
      >
        {options.map((option) => (
          <div
            key={option}
            className={styles.select_item}
            onClick={() => handleSelectOption(option)}
          >
            {option}
          </div>
        ))}
      </div>
    </div>
  );
};

export default Select;
