import { Renderer } from "@k8slens/extensions";
import React from "react";
import { NetworkPolicyViewer } from "network-policy-viewer";
import "network-policy-viewer/index.css";
import * as yaml from "js-yaml";
import { observable } from "mobx";
import { observer } from "mobx-react";

const {
  K8sApi: { podsApi, namespacesApi },
} = Renderer;

// Auto-fit component that triggers centering after NetworkPolicyViewer renders
const AutoFitViewer: React.FC<{
  networkPolicy: string;
  pods?: string[];
  namespaces?: string[];
  style: React.CSSProperties;
  canvasStyle: React.CSSProperties;
}> = ({ networkPolicy, pods, namespaces, style, canvasStyle }) => {
  const containerRef = React.useRef<HTMLDivElement>(null);

  React.useEffect(() => {
    // Multiple attempts to center the diagram after rendering
    const attemptFitView = () => {
      if (containerRef.current) {
        const reactFlowElement = containerRef.current.querySelector('.react-flow');
        if (reactFlowElement) {
          try {
            // Try to access the React Flow instance through various methods
            
            // Method 1: Access the store through the global window object
            const globalStore = (window as any).__REACT_FLOW_STORE__;
            if (globalStore && typeof globalStore.fitView === 'function') {
              console.debug('Triggering fitView via global store');
              globalStore.fitView({ padding: 0.2 });
              return;
            }

            // Method 2: Look for React fiber and find the store
            const fiberKey = Object.keys(reactFlowElement).find(key => 
              key.startsWith('__reactFiber') || key.startsWith('__reactInternalInstance')
            );
            
            if (fiberKey) {
              let fiber = (reactFlowElement as any)[fiberKey];
              let attempts = 0;
              
              while (fiber && attempts < 20) {
                if (fiber.memoizedProps?.store || fiber.stateNode?.store) {
                  const store = fiber.memoizedProps?.store || fiber.stateNode?.store;
                  if (store && typeof store.fitView === 'function') {
                    console.debug('Triggering fitView via React fiber store');
                    store.fitView({ padding: 0.2 });
                    return;
                  }
                }
                fiber = fiber.return || fiber.child || fiber.sibling;
                attempts++;
              }
            }

            // Method 3: Try to find zoom controls and simulate click
            const controls = reactFlowElement.querySelector('.react-flow__controls');
            if (controls) {
              const fitViewButton = controls.querySelector('[title*="fit"], [title*="Fit"], .react-flow__controls-fitview');
              if (fitViewButton) {
                console.debug('Triggering fitView via controls button');
                (fitViewButton as HTMLElement).click();
                return;
              }
            }

            // Method 4: Manual zoom calculation and positioning with constrained area
            const nodes = reactFlowElement.querySelectorAll('.react-flow__node');
            if (nodes.length > 0) {
              console.debug('Attempting manual centering with constrained grid');
              
              let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
              
              nodes.forEach(node => {
                const rect = node.getBoundingClientRect();
                const containerRect = reactFlowElement.getBoundingClientRect();
                const x = rect.left - containerRect.left;
                const y = rect.top - containerRect.top;
                
                minX = Math.min(minX, x);
                minY = Math.min(minY, y);
                maxX = Math.max(maxX, x + rect.width);
                maxY = Math.max(maxY, y + rect.height);
              });
              
              if (minX !== Infinity) {
                // Calculate diagram bounds with padding
                const padding = 50;
                const diagramWidth = maxX - minX + (padding * 2);
                const diagramHeight = maxY - minY + (padding * 2);
                const containerRect = reactFlowElement.getBoundingClientRect();
                
                // Calculate scale to fit the diagram in the container
                const scaleX = containerRect.width / diagramWidth;
                const scaleY = containerRect.height / diagramHeight;
                const scale = Math.min(scaleX, scaleY, 1.5); // Cap at 1.5x zoom
                
                // Center the scaled diagram
                const scaledDiagramWidth = diagramWidth * scale;
                const scaledDiagramHeight = diagramHeight * scale;
                const centerX = (minX + maxX) / 2;
                const centerY = (minY + maxY) / 2;
                const targetX = (containerRect.width / 2) - (centerX * scale);
                const targetY = (containerRect.height / 2) - (centerY * scale);
                
                const zoomPane = reactFlowElement.querySelector('.react-flow__zoompane') as HTMLElement;
                if (zoomPane) {
                  zoomPane.style.transform = `translate(${targetX}px, ${targetY}px) scale(${scale})`;
                  
                  // Try to constrain the pan area by setting translate extent
                  try {
                    const reactFlowWrapper = reactFlowElement.querySelector('.react-flow__renderer') as HTMLElement;
                    if (reactFlowWrapper) {
                      // Constrain panning to just around the diagram area
                      const constrainedWidth = Math.max(scaledDiagramWidth, containerRect.width);
                      const constrainedHeight = Math.max(scaledDiagramHeight, containerRect.height);
                      
                      reactFlowWrapper.style.maxWidth = `${constrainedWidth}px`;
                      reactFlowWrapper.style.maxHeight = `${constrainedHeight}px`;
                      reactFlowWrapper.style.overflow = 'hidden';
                    }
                  } catch (e) {
                    console.debug('Could not constrain pan area:', e);
                  }
                }
              }
            }

          } catch (e) {
            console.debug('Could not trigger auto-fit:', e);
          }
        }
      }
    };

    // Try multiple times with increasing delays to ensure React Flow is ready
    const timers = [
      setTimeout(attemptFitView, 500),
      setTimeout(attemptFitView, 1000),
      setTimeout(attemptFitView, 2000),
      setTimeout(attemptFitView, 3000),
    ];

    return () => timers.forEach(timer => clearTimeout(timer));
  }, [networkPolicy, pods, namespaces]);

  return (
    <div ref={containerRef} style={{ width: '100%', height: '100%' }}>
      <style>{`
        .react-flow__background {
          background-size: 20px 20px !important;
          background-image: 
            linear-gradient(to right, #f1f1f1 1px, transparent 1px),
            linear-gradient(to bottom, #f1f1f1 1px, transparent 1px) !important;
        }
        .react-flow__zoompane {
          cursor: grab !important;
        }
        .react-flow__zoompane:active {
          cursor: grabbing !important;
        }
        .react-flow {
          overflow: hidden !important;
        }
      `}</style>
      <NetworkPolicyViewer
        networkPolicy={networkPolicy}
        pods={pods}
        namespaces={namespaces}
        style={style}
        canvasStyle={canvasStyle}
      />
    </div>
  );
};

@observer
export class NetworkPolicyComponent extends React.Component<
  Renderer.Component.KubeObjectDetailsProps<Renderer.K8sApi.NetworkPolicy>
> {
  @observable private pods: string[];
  @observable private namespaces: string[];

  async componentDidMount() {
    this.pods = (await podsApi.list()).map((p) => yaml.dump(p.toPlainObject()));
    this.namespaces = (await namespacesApi.list()).map((n) =>
      yaml.dump(n.toPlainObject())
    );
    // force rerender hack
    this.setState({});
  }

  render() {
    return (
      <div>
        <Renderer.Component.DrawerTitle>
          NetworkPolicyViewer
        </Renderer.Component.DrawerTitle>
        <AutoFitViewer
          networkPolicy={yaml.dump(this.props.object.toPlainObject())}
          pods={this.pods}
          namespaces={this.namespaces}
          style={{ 
            display: "flex", 
            width: "100%", 
            height: "70vh",
            justifyContent: "center",
            alignItems: "center",
            overflow: "hidden"
          }}
          canvasStyle={{ 
            width: "100%", 
            height: "70vh",
            border: "1px solid #ddd",
            borderRadius: "4px"
          }}
        />
      </div>
    );
  }
}
