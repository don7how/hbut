import { View, Text, ScrollView } from "@tarojs/components";
import { useState, cloneElement, isValidElement } from "react";
import { AtIcon } from "taro-ui";
import "./Dropdown.css";

/** 筛选栏容器：竖向堆叠的整行筛选项 */
export function FilterBar({ children, className = "" }) {
	return <View className={`dropdown-bar ${className}`}>{children}</View>;
}

/**
 * 统一下拉选择器（自定义底部弹层，替代原生 Picker）
 *
 * @param {string}   label       行首标签（默认触发器用）
 * @param {string}   title       弹层标题（默认取 label）
 * @param {string[]} options     选项文本数组
 * @param {number|number[]} value 单选=索引；多选=索引数组
 * @param {boolean}  multiple    是否多选
 * @param {string}   allLabel    多选时的「全部」项文案；提供后弹层顶部出现该项，选它=清空
 * @param {string}   placeholder 无选中时的占位文案
 * @param {Function} onChange    单选回调(idx:number) / 多选回调(idx:number[])
 * @param {ReactNode} children   自定义触发器（提供后忽略默认整行样式）
 * @param {boolean}  disabled
 */
export default function Dropdown({
	label,
	title,
	options = [],
	value,
	multiple = false,
	allLabel,
	placeholder = "请选择",
	onChange,
	children,
	disabled = false,
}) {
	const [open, setOpen] = useState(false);
	const [draft, setDraft] = useState([]);

	const selectedArr = multiple ? (Array.isArray(value) ? value : []) : [];

	const openSheet = () => {
		if (disabled) return;
		if (multiple) setDraft(selectedArr);
		setOpen(true);
	};
	const close = () => setOpen(false);

	// 触发器显示文案
	let displayText;
	if (multiple) {
		if (selectedArr.length === 0) displayText = allLabel || placeholder;
		else if (selectedArr.length === 1) displayText = options[selectedArr[0]];
		else displayText = `已选 ${selectedArr.length} 项`;
	} else {
		displayText =
			value != null && options[value] != null ? options[value] : placeholder;
	}

	const isActive = (idx) =>
		multiple ? draft.includes(idx) : Number(value) === idx;

	const handleSingle = (idx) => {
		onChange?.(idx);
		close();
	};
	const toggleDraft = (idx) => {
		setDraft((prev) =>
			prev.includes(idx) ? prev.filter((i) => i !== idx) : [...prev, idx],
		);
	};
	const confirmMulti = () => {
		onChange?.([...draft].sort((a, b) => a - b));
		close();
	};

	// 触发器：自定义 children 时注入点击事件，否则渲染默认整行
	const trigger =
		children && isValidElement(children) ? (
			cloneElement(children, { onClick: openSheet })
		) : (
			<View
				className={`dropdown-cell ${disabled ? "is-disabled" : ""}`}
				onClick={openSheet}
			>
				{label ? <Text className="dropdown-cell-label">{label}</Text> : null}
				<View className="dropdown-cell-value">
					<Text className="dropdown-cell-text">{displayText}</Text>
					<AtIcon
						value="chevron-down"
						size={14}
						color="#9aa7b8"
						className="dropdown-cell-arrow"
					/>
				</View>
			</View>
		);

	return (
		<>
			{trigger}

			{open ? (
				<View className="dropdown-mask" onClick={close}>
					<View
						className="dropdown-sheet"
						onClick={(e) => e.stopPropagation()}
					>
						<View className="dropdown-sheet-head">
							<Text className="dropdown-sheet-btn" onClick={close}>
								取消
							</Text>
							<Text className="dropdown-sheet-title">
								{title || label || "请选择"}
							</Text>
							{multiple ? (
								<Text
									className="dropdown-sheet-btn is-primary"
									onClick={confirmMulti}
								>
									确定
								</Text>
							) : (
								<Text className="dropdown-sheet-btn is-hidden">确定</Text>
							)}
						</View>

						<ScrollView scrollY className="dropdown-sheet-body">
							{multiple && allLabel ? (
								<View
									className={`dropdown-option ${draft.length === 0 ? "is-active" : ""}`}
									onClick={() => setDraft([])}
								>
									<Text className="dropdown-option-text">
										{allLabel}
									</Text>
									{draft.length === 0 ? (
										<AtIcon value="check" size={16} color="#47a5fd" />
									) : null}
								</View>
							) : null}

							{options.map((opt, idx) => (
								<View
									key={idx}
									className={`dropdown-option ${isActive(idx) ? "is-active" : ""}`}
									onClick={() =>
										multiple ? toggleDraft(idx) : handleSingle(idx)
									}
								>
									<Text className="dropdown-option-text">{opt}</Text>
									{isActive(idx) ? (
										<AtIcon value="check" size={16} color="#47a5fd" />
									) : null}
								</View>
							))}
						</ScrollView>
					</View>
				</View>
			) : null}
		</>
	);
}
