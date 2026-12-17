import { AgChartsEnterpriseModule } from "ag-charts-enterprise";
import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";

import type {
  ColDef,
  ColGroupDef,
  CsvExportParams,
  ExcelExportParams,
  GridApi,
  GridOptions,
  GridReadyEvent,
  SideBarDef,
  Theme,
} from "ag-grid-community";
import {
  AllCommunityModule,
  enableDevValidations,
  themeAlpine,
  themeBalham,
  themeMaterial,
  themeQuartz,
} from "ag-grid-community";
import {
  CellSelectionModule,
  ClipboardModule,
  ColumnMenuModule,
  ColumnsToolPanelModule,
  ContextMenuModule,
  ExcelExportModule,
  IntegratedChartsModule,
  MasterDetailModule,
  MultiFilterModule,
  NewFiltersToolPanelModule,
  PivotModule,
  RichSelectModule,
  RowGroupingModule,
  RowGroupingPanelModule,
  RowNumbersModule,
  SetFilterModule,
  SideBarModule,
  SparklinesModule,
  StatusBarModule,
} from "ag-grid-enterprise";
import { AgGridReact } from "ag-grid-react";

import styles from "./PerformanceExample.module.css";
import { Toolbar } from "./Toolbar";
import {
  chartThemeOverrides,
  getDefaultChartThemes,
} from "./config/chartOverrides";
import {
  autoGroupColDef,
  columnTypes,
  dataTypeDefinitions,
  largeColCount,
  largeDefaultCols,
  smallColCount,
  smallDefaultCols,
} from "./config/colDefs";
import { excelStyles } from "./config/excelStyles";
import { COUNTRY_CODES, countries, createRowItem, extraColumns } from "./data";
import { createDataSizeValue } from "./utils";

const IS_SSR = typeof window === "undefined";

const AgGridReactMemo = memo(AgGridReact);

const themeMap: Record<string, Theme> = {
  alpine: themeAlpine,
  balham: themeBalham,
  material: themeMaterial,
  quartz: themeQuartz,
};

if (import.meta.env.DEV) {
  enableDevValidations();
}

const modules = [
  AllCommunityModule,
  ClipboardModule,
  ColumnsToolPanelModule,
  ExcelExportModule,
  NewFiltersToolPanelModule,
  MasterDetailModule,
  ColumnMenuModule,
  ContextMenuModule,
  MultiFilterModule,
  CellSelectionModule,
  RichSelectModule,
  RowGroupingModule,
  RowGroupingPanelModule,
  SetFilterModule,
  SideBarModule,
  StatusBarModule,
  PivotModule,
  RowNumbersModule,
  IntegratedChartsModule.with(AgChartsEnterpriseModule),
  SparklinesModule.with(AgChartsEnterpriseModule),
];

const staticGridOptions: GridOptions = {
  statusBar: {
    statusPanels: [
      {
        statusPanel: "agTotalAndFilteredRowCountComponent",
        key: "totalAndFilter",
        align: "left",
      },
      { statusPanel: "agSelectedRowCountComponent", align: "left" },
      { statusPanel: "agAggregationComponent", align: "right" },
    ],
  },
  cellSelection: {
    enableHeaderHighlight: true,
    handle: {
      mode: "fill",
    },
  },
  rowSelection: {
    mode: "multiRow",
  },
  initialGroupOrderComparator: ({ nodeA, nodeB }) => {
    const aKey = nodeA.key || "";
    const bKey = nodeB.key || "";
    if (aKey < bKey) {
      return -1;
    }
    if (aKey > bKey) {
      return 1;
    }
    return 0;
  },
  enableRtl: IS_SSR ? false : /[?&]rtl=true/.test(window.location.search),
  pivotPanelShow: "always",
  enableCharts: true,
  undoRedoCellEditing: true,
  undoRedoCellEditingLimit: 50,
  rowNumbers: true,
  autoGroupColumnDef: autoGroupColDef,
  chartThemeOverrides: chartThemeOverrides,
  excelStyles: excelStyles,
  enableFilterHandlers: true,
  rowDragManaged: true,
  rowDragMultiRow: true,
  loadingOverlayComponent: () => (
    <div className="ag-overlay-loading-center" role="presentation">
      <div aria-live="polite" aria-atomic="true">
        Generating rows....
      </div>
    </div>
  ),
};

const PerformanceExampleInner = ({
  darkMode,
  theme,
  isSmall,
}: {
  darkMode: boolean;
  theme: string;
  isSmall: boolean;
}) => {
  const gridRef = useRef<AgGridReact>(null as any);
  const loadInstance = useRef(0);
  const dataIntervalId = useRef<ReturnType<typeof setInterval> | null>(null);
  const dataTimeoutId = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dataSizeTimeoutId = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [gridThemeStr, setGridThemeStr] = useState(theme);

  const gridTheme = themeMap[gridThemeStr] || themeQuartz;
  const chartThemes = getDefaultChartThemes(darkMode);
  const themeClass = darkMode
    ? `ag-theme-${gridThemeStr}-dark`
    : `ag-theme-${gridThemeStr}`;

  const [base64Flags, setBase64Flags] = useState<Record<string, string>>();
  const [defaultCols, setDefaultCols] = useState<(ColDef | ColGroupDef)[]>();
  const [defaultColCount, setDefaultColCount] = useState<number>(0);
  const [columnDefs, setColumnDefs] = useState<(ColDef | ColGroupDef)[]>();
  const [rowData, setRowData] = useState<unknown[]>();
  const [isLoading, setIsLoading] = useState(true);
  const [rowCols, setRowCols] = useState<[number, number][]>([]);
  const [dataSize, setDataSize] = useState<string>();

  const defaultExportParams = useMemo<ExcelExportParams | CsvExportParams>(
    () => ({
      headerRowHeight: 40,
      rowHeight: 30,
      fontSize: 14,
      addImageToCell: (rowIndex, column, value) => {
        if (column.getColId() === "country" && base64Flags) {
          return {
            image: {
              id: value,
              base64: base64Flags[COUNTRY_CODES[value]],
              imageType: "png",
              width: 20,
              height: 12,
              position: {
                offsetX: 17,
                offsetY: 14,
              },
            },
            value,
          };
        }
        return undefined;
      },
    }),
    [base64Flags],
  );

  const defaultColDef = useMemo<ColDef>(
    () => ({
      minWidth: 50,
      editable: true,
      filter: true,
      floatingFilter: !isSmall,
      enableCellChangeFlash: true,
    }),
    [isSmall],
  );
  const sideBar = useMemo<SideBarDef>(
    () => ({
      toolPanels: ["columns", "filters-new"],
      position: "right",
      defaultToolPanel: "columns",
      hiddenByDefault: isSmall,
    }),
    [isSmall],
  );

  const onGridReady = useCallback((event: GridReadyEvent) => {
    if (!IS_SSR && document.documentElement.clientWidth <= 1024) {
      event.api.closeToolPanel();
    }
  }, []);

  const createData = (newDataSize: string) => {
    loadInstance.current += 1;
    const loadInstanceCopy = loadInstance.current;
    const startTime = Date.now();

    if (dataIntervalId.current) {
      clearInterval(dataIntervalId.current);
      dataIntervalId.current = null;
    }
    if (dataTimeoutId.current) {
      clearTimeout(dataTimeoutId.current);
      dataTimeoutId.current = null;
    }

    const colCount = parseInt(newDataSize?.split("x")[1] ?? "0", 10);
    const rowCount = parseFloat(newDataSize?.split("x")[0] ?? "0");
    const colDefs = createCols(colCount);

    let row = 0;
    const data: unknown[] = [];
    const loopCount = rowCount > 10000 ? 10000 : 1000;

    dataIntervalId.current = window.setInterval(() => {
      if (loadInstanceCopy !== loadInstance.current) {
        if (dataIntervalId.current) {
          clearInterval(dataIntervalId.current);
          dataIntervalId.current = null;
        }
        return;
      }

      for (let i = 0; i < loopCount; i += 1) {
        if (row < rowCount) {
          const rowItem = createRowItem(
            row,
            colCount,
            defaultCols?.length ?? 0,
            defaultColCount,
          );
          data.push(rowItem);
          row += 1;
        } else {
          break;
        }
      }

      if (row >= rowCount) {
        const elapsedTime = Date.now() - startTime;
        const minDisplayTime = 500;
        const remainingTime = Math.max(0, minDisplayTime - elapsedTime);

        dataTimeoutId.current = window.setTimeout(() => {
          setIsLoading(false);
          setColumnDefs(colDefs);
          setRowData(data);
        }, remainingTime);

        if (dataIntervalId.current) {
          clearInterval(dataIntervalId.current);
          dataIntervalId.current = null;
        }
      }
    }, 0);
  };

  const setCountryColumnPopupEditor = (themeName: string, gridApi: GridApi) => {
    if (!gridApi || !columnDefs) {
      return;
    }
    const participantGroup = columnDefs.find(
      (group) => group.headerName === "Participant",
    );
    if (!participantGroup) {
      return;
    }

    const countryColumn: ColDef = (
      participantGroup as ColGroupDef
    ).children.find(
      (column) => (column as ColDef).field === "country",
    ) as ColDef;
    countryColumn.cellEditorPopup = themeName.includes("material");

    setColumnDefs([...columnDefs]);
  };

  useEffect(() => {
    const newDefaultCols = isSmall ? smallDefaultCols : largeDefaultCols;
    const newDefaultColCount = isSmall ? smallColCount : largeColCount;

    setDefaultCols(newDefaultCols);
    setDefaultColCount(newDefaultColCount);

    const newRowsCols: [number, number][] = [
      [100, newDefaultColCount],
      [1_000, newDefaultColCount],
    ];

    if (!isSmall) {
      newRowsCols.push(
        [10_000, 100],
        [50_000, newDefaultColCount],
        [100_000, newDefaultColCount],
      );
    }

    setDataSize(createDataSizeValue(newRowsCols[1][0], newRowsCols[1][1]));
    setRowCols(newRowsCols);
  }, [isSmall]);

  useEffect(() => {
    let isMounted = true;
    const controller = new AbortController();
    const flags: Record<string, string> = {};

    const loadFlags = async () => {
      try {
        const promiseArray = countries.map(async (country) => {
          const countryCode = COUNTRY_CODES[country.country];

          const response = await fetch(
            `https://flagcdn.com/w20/${countryCode}.png`,
            { signal: controller.signal },
          );
          const blob = await response.blob();
          return await new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => {
              flags[countryCode] = String(reader.result);
              resolve(reader.result);
            };
            reader.readAsDataURL(blob);
          });
        });

        await Promise.all(promiseArray);
        if (isMounted) {
          setBase64Flags(flags);
        }
      } catch (error) {
        if (controller.signal.aborted) {
          return;
        }
        void error;
        // Leave flags unset on fetch failures.
      }
    };

    loadFlags();

    return () => {
      isMounted = false;
      controller.abort();
    };
  }, []);

  const createCols = (colCount: number) => {
    // start with a copy of the default cols
    const columns: (ColDef | ColGroupDef)[] =
      defaultCols?.slice(0, colCount) ?? [];

    // Group extra columns by their group name
    const groups = new Map<string, ColDef[]>();
    for (let col = defaultColCount; col < colCount; col += 1) {
      const extraColIndex = col - defaultColCount;
      const colConfig = extraColumns[extraColIndex % extraColumns.length];
      const colDef: ColDef = {
        headerName: colConfig.headerName,
        field: `col${col}`,
        width: 150,
        editable: true,
      };
      switch (colConfig.dataType) {
        case "currency":
          colDef.cellDataType = "currency";
          colDef.filter = "agNumberColumnFilter";
          colDef.width = 160;
          break;
        case "percent":
          colDef.filter = "agNumberColumnFilter";
          colDef.valueFormatter = (params) =>
            params.value != null ? `${params.value.toFixed(1)}%` : "";
          colDef.width = 130;
          break;
        case "rating":
          colDef.filter = "agNumberColumnFilter";
          colDef.width = 120;
          break;
        case "text":
          colDef.filter = "agSetColumnFilter";
          colDef.width = 160;
          break;
        case "number":
        default:
          colDef.filter = "agNumberColumnFilter";
          colDef.width = 140;
          break;
      }
      const group = colConfig.group;
      if (!groups.has(group)) {
        groups.set(group, []);
      }
      groups.get(group)!.push(colDef);
    }

    for (const [groupName, children] of groups) {
      columns.push({
        headerName: groupName,
        children,
      });
    }

    return columns;
  };

  const createDataRef = useRef(createData);
  createDataRef.current = createData;

  useEffect(() => {
    if (dataSize) {
      setIsLoading(true);
      if (dataSizeTimeoutId.current) {
        clearTimeout(dataSizeTimeoutId.current);
      }
      dataSizeTimeoutId.current = window.setTimeout(() => {
        createDataRef.current(dataSize);
      }, 10);
    }
    return () => {
      if (dataSizeTimeoutId.current) {
        clearTimeout(dataSizeTimeoutId.current);
        dataSizeTimeoutId.current = null;
      }
    };
  }, [dataSize]);

  useEffect(() => {
    return () => {
      loadInstance.current += 1;
      if (dataIntervalId.current) {
        clearInterval(dataIntervalId.current);
        dataIntervalId.current = null;
      }
      if (dataTimeoutId.current) {
        clearTimeout(dataTimeoutId.current);
        dataTimeoutId.current = null;
      }
      if (dataSizeTimeoutId.current) {
        clearTimeout(dataSizeTimeoutId.current);
        dataSizeTimeoutId.current = null;
      }
    };
  }, []);

  return (
    <div className={styles.exampleWrapper}>
      <Toolbar
        gridRef={gridRef}
        dataSize={dataSize}
        setDataSize={setDataSize}
        rowCols={rowCols}
        gridTheme={gridThemeStr}
        setGridTheme={setGridThemeStr}
        setCountryColumnPopupEditor={setCountryColumnPopupEditor}
      />
      <section className={styles.gridWrapper}>
        <div id="myGrid" className={`${styles.gridSurface} ${themeClass}`}>
          <AgGridReactMemo
            ref={gridRef}
            modules={modules}
            gridOptions={staticGridOptions}
            theme={gridTheme}
            chartThemes={chartThemes}
            columnDefs={columnDefs}
            rowData={rowData}
            loading={isLoading}
            defaultColDef={defaultColDef}
            sideBar={sideBar}
            columnTypes={columnTypes}
            dataTypeDefinitions={dataTypeDefinitions}
            rowGroupPanelShow={isSmall ? undefined : "always"}
            defaultCsvExportParams={defaultExportParams as CsvExportParams}
            defaultExcelExportParams={defaultExportParams as ExcelExportParams}
            onGridReady={onGridReady}
          />
        </div>
      </section>
    </div>
  );
};

export const PerformanceExample = () => {
  const darkMode = false;
  const [gridThemeStr] = useState<string>(() => {
    if (IS_SSR) {
      return "quartz";
    }
    return new URLSearchParams(window.location.search).get("theme") ?? "quartz";
  });
  const [small] = useState(() =>
    IS_SSR
      ? false
      : document.documentElement.clientHeight <= 415 ||
        document.documentElement.clientWidth < 768,
  );

  return (
    <PerformanceExampleInner
      darkMode={darkMode}
      theme={gridThemeStr}
      isSmall={small}
    />
  );
};
