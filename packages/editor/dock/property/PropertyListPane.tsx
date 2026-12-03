import React from 'react';
import {PropertyList} from '../../index.ts';
import {ClientConn} from '@ticlo/core/editor.ts';
import {TicloLayoutContext, TicloLayoutContextType} from '../../component/LayoutContext.ts';

interface Props {
  conn: ClientConn;
}

interface State {
  selectedPaths: string[];
}

export class PropertyListPane extends React.PureComponent<Props, State> {
  static contextType = TicloLayoutContextType;
  declare context: TicloLayoutContext;

  state: State = {selectedPaths: []};

  onChange(selectedPaths: string[]) {
    this.setState({selectedPaths});
  }

  onSourceChange(source: any): void {}

  componentDidMount(): void {
    this.context?.getSelectedPaths().listen(this);
  }
  componentWillUnmount(): void {
    this.context?.getSelectedPaths().unlisten(this);
  }

  render() {
    const {conn} = this.props;
    const paths = this.state.selectedPaths ?? [];
    const stage = this.context?.activeStage;
    // A stage publishes its selection array to the pane. The tree can select the same paths independently.
    const fromBlockStage = stage?.kind === 'dataflow' && stage.conn === conn && stage.selection.paths === paths;

    return (
      <PropertyList
        conn={conn}
        paths={paths}
        fromBlockStage={fromBlockStage}
        style={{width: '100%', height: '100%', padding: '8px'}}
      />
    );
  }
}
